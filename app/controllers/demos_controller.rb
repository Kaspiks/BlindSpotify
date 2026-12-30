# frozen_string_literal: true

# The songs testers can try. Everything here asks who is there again; having the link is not enough.
class DemosController < ApplicationController
  include SendsPieces

  # A song is up to ten parts, each in four pieces.
  rate_limit to: 240, within: 1.minute, only: :audio, by: -> { current_user&.id || request.remote_ip }, name: "demo-audio"

  before_action :set_demo, except: :index
  before_action :require_ready, only: %i[audio reveal]
  before_action(only: %i[index show]) { response.headers["Cache-Control"] = "private, no-store" }

  # The link everybody has. With one song open it goes straight to it.
  def index
    return closed(:closed) unless SongDemo.open_to?(current_user)

    @demos = SongDemo.playing
    return closed(:off) if @demos.empty?
    return if @demos.many?

    @demo = @demos.first
    play
  end

  # A song that was closed or deleted leads to the ones that are open.
  def show
    return play if @state == :ready
    return redirect_to(demos_path) if @state == :off && SongDemo.playing.any?

    closed(@state)
  end

  def audio
    file = @demo.audio(params[:part])
    return head :not_found unless file
    return send_piece(file) if piece_wanted?(file)

    response.headers["Cache-Control"] = "private, no-store"
    send_data file.download, type: "audio/mpeg", disposition: "inline"
  rescue ActiveStorage::FileNotFoundError
    head :not_found
  end

  # What was playing. The page asks only after a guess, so the answer is never in it before.
  def reveal
    return head :conflict unless params[:version] == @demo.version

    track = @demo.track
    render json: { title: track.title, artist: track.artist_name, year: track.release_year, cover: track.album_cover_url }
  end

  private

  def set_demo
    @demo = SongDemo.find_by(id: params[:id])
    # Whoever may not play learns nothing about which ones there are.
    @state = @demo ? @demo.state_for(current_user) : SongDemo.new.state_for(current_user)
  end

  def require_ready
    head(@state == :closed ? :forbidden : :not_found) unless @state == :ready
  end

  def play
    @more = SongDemo.playing.any? { |demo| demo != @demo }
    render :show, layout: "live_room"
  end

  def closed(state)
    @state = state
    render :closed, status: state == :closed ? :forbidden : :ok
  end
end
