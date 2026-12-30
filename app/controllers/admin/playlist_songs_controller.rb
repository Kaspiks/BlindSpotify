# frozen_string_literal: true

module Admin
  # Filling a playlist with songs that are in other playlists.
  class PlaylistSongsController < BaseController
    MOST_FOUND = 100

    before_action :set_playlist

    def index
      @query = params[:q].to_s.squish.first(100)
      @from = Playlist.find_by(id: params[:from])
      @tracks = search
    end

    def create
      tracks = Track.where(id: params[:track_ids]).includes(:playlist).in_order_of(:id, Array(params[:track_ids]).map(&:to_i))
      count = ::Playlists::CopySongs.call(@playlist, tracks)
      redirect_to admin_playlist_path(@playlist), notice: t_context(".success", count: count), status: :see_other
    end

    def destroy
      @playlist.tracks.find(params[:id]).destroy!
      @playlist.update!(imported_tracks_count: @playlist.tracks.count)
      redirect_to admin_playlist_path(@playlist), notice: t_context(".success"), status: :see_other
    rescue ActiveRecord::InvalidForeignKey
      redirect_to admin_playlist_path(@playlist), alert: t_context(".in_use"), status: :see_other
    end

    private

    def set_playlist
      @playlist = Playlist.find(params[:playlist_id])
    end

    def search
      return Track.none if @query.blank? && @from.nil?

      found = Track.where.not(playlist_id: @playlist.id).includes(:playlist)
      found = found.where(playlist_id: @from.id) if @from
      found = found.merge(Track.title_matches(@query).or(Track.artist_name_matches(@query))) if @query.present?
      found.order(:playlist_id, :position).limit(MOST_FOUND)
    end
  end
end
