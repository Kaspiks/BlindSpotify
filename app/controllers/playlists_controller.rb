# frozen_string_literal: true

class PlaylistsController < ApplicationController
  include PresenterHelpers

  before_action :set_playlist, only: %i[show destroy import status split_stems stop_stems download_stem cards]

  presents_index :playlists, presenter_class: Playlists::IndexPresenter, decorator: false
  presents_form :form, presenter_class: Playlists::FormPresenter

  def index
    @playlists = policy_scope(Playlist).includes(:genre, :tracks, :user).order(created_at: :desc)
    @decks = Access.for(current_user).decks(:view).includes(:aruco_deck_slots, :qr_cards_pdf_attachment).order(:name)
    authorize Playlist
  end

  def show
    authorize @playlist
    @presenter = Playlists::ShowPresenter.new(playlist: @playlist)
  end

  def new
    @playlist = current_user.playlists.build
    authorize @playlist
    @playlist.full_song_import = policy(@playlist).use_song_server? && (params[:source] == "spotify" || !policy(@playlist).import_from_deezer?)
    @form = Playlists::Form.new(@playlist)
    @form.playlist_url = Playlist.extract_spotify_url(params[:link].to_s) if @playlist.full_song_import?
  end

  def create
    @playlist = current_user.playlists.build
    @form = Playlists::Form.new(@playlist)
    authorize @playlist

    if @form.create(playlist_params)
      notice = @form.should_import? ? t_context(".success_importing") : t_context(".success")
      redirect_to @playlist, notice: notice, allow_other_host: true
    else
      render_action_with_errors(:new, object: @form)
    end
  end

  def destroy
    authorize @playlist
    @playlist.destroy
    redirect_to playlists_path, notice: t_context(".success")
  rescue ActiveRecord::InvalidForeignKey
    redirect_to playlist_path(@playlist), alert: t_context(".in_use")
  end

  def import
    authorize @playlist
    if @playlist.full_song_import?
      SongServerJob.start(@playlist) unless @playlist.song_server_running?
      return redirect_to playlist_path(@playlist), notice: t_context(".success")
    end

    if @playlist.spotify?
      # Songs already here stay, with the stems that cost GPU time; only missing ones are added.
      @playlist.update!(import_status: "pending", import_error: nil)
      SongServerJob.start(@playlist)
      return redirect_to playlist_path(@playlist), notice: t_context(".success")
    end

    @playlist.tracks.destroy_all
    @playlist.update!(import_status: 'pending', imported_tracks_count: 0, tracks_count: 0, import_error: nil)
    PlaylistImportJob.perform_later(@playlist.id)
    redirect_to @playlist, notice: t_context(".success"), allow_other_host: true
  end

  def download_stem
    authorize @playlist
    stem = TrackStem.joins(:track).where(tracks: { playlist_id: @playlist.id }).find(params[:stem_id])
    blob = stem.audio.blob
    filename = "#{stem.track.display_name} - #{stem.name}.flac"
    response.headers["Content-Disposition"] = ActionDispatch::Http::ContentDisposition.format(
      disposition: "attachment", filename: filename
    )
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Content-Length"] = blob.byte_size.to_s
    response.content_type = "audio/flac"
    self.response_body = Enumerator.new { |out| blob.download { |chunk| out << chunk } }
  end

  # The printable cards, for those who may print them.
  def cards
    authorize @playlist
    file = @playlist.qr_cards_pdf
    return redirect_to playlist_path(@playlist), alert: t_context(".not_ready") unless file.attached?

    send_data file.download, filename: "#{@playlist.name.parameterize.presence || "playlist"}-cards.pdf", type: "application/pdf"
  end

  def split_stems
    authorize @playlist
    @playlist.start_splitting! unless @playlist.song_server_running?
    redirect_to playlist_path(@playlist)
  end

  def stop_stems
    authorize @playlist, :split_stems?
    @playlist.stop_splitting!
    redirect_to playlist_path(@playlist)
  end

  def status
    authorize @playlist, :show?
    render json: {
      status: @playlist.import_status,
      imported_tracks_count: @playlist.imported_tracks_count,
      tracks_count: @playlist.tracks_to_import,
      progress: @playlist.import_progress_percentage,
      stalled: @playlist.song_server_stalled?,
      stems: { ready: @playlist.stems_counts["ready"], total: @playlist.stems_total, running: @playlist.song_server_running? }
    }
  end

  private

  def set_playlist
    @playlist = Access.for(current_user).playlists(action_name == "cards" ? :print : :view).find(params[:id])
  end

  def playlist_params
    params.require(:playlists_form).permit(:name, :genre_id, :description, :playlist_url, :split_stems,
                                           :full_song_import, :import_source, source_files: [])
  end
end
