# frozen_string_literal: true

require "open3"

module Tracks
  # POST /q/:token/deck_scan
  class DeckScanActionsController < ApplicationController
    MAX_PHOTO = 15.megabytes
    ScanFailed = Class.new(StandardError)

    skip_before_action :authenticate_user!
    # Each photo starts a program on the server.
    rate_limit to: 30, within: 1.minute, with: -> { render json: { tracks: [], error: "Too many photos" }, status: :too_many_requests }

    def create
      unless Access.for(current_user).can?("aruco.access")
        return render json: { tracks: [], error: t("controllers.tracks.aruco_off") }, status: :forbidden
      end

      track = Track.find_by!(token: params[:token])
      deck = ArucoDeck.find(params[:deck]) if params[:deck].present?
      raise ActiveRecord::RecordNotFound if deck && !Access.for(current_user).deck?(deck, :play)

      image = params[:image] || params[:photo]
      unless image.respond_to?(:tempfile) && image.tempfile.present?
        return render json: { tracks: [], error: "No image provided" }, status: :unprocessable_entity
      end

      if image.size > MAX_PHOTO
        return render json: { tracks: [], error: "The photo is too large" }, status: :unprocessable_entity
      end

      path = image.tempfile.path
      marker_ids = run_aruco_detection(path)

      positions = marker_ids.map { |id| id + 1 }.uniq
      render json: { tracks: songs_on(positions, deck, track.playlist) }
    rescue ActiveRecord::RecordNotFound
      render json: { tracks: [], error: "Track not found" }, status: :not_found
    rescue ScanFailed => e
      Rails.logger.error "[DeckScan] #{e.message}"
      render json: { tracks: [], error: t("controllers.tracks.scan_failed") }, status: :unprocessable_entity
    end

    private

    # The number on a deck card is its place in the deck; on a playlist card it is the song's place in the playlist.
    def songs_on(numbers, deck, playlist)
      cards = if deck
                deck.aruco_deck_slots.includes(:track).where(position: numbers).order(:position).map { |slot| [slot.position, slot.track] }
              else
                playlist.tracks.ordered.where(position: numbers).map { |song| [song.position, song] }
              end

      cards.map do |number, song|
        { position: number, title: song.title, artist_name: song.artist_name, release_year: song.release_year }
      end
    end

    # Finding no marker is an answer. A reader that breaks is not, so it must not look like "no cards".
    def run_aruco_detection(image_path)
      out, err, status = Open3.capture3("python3", Rails.root.join("scripts/aruco/detect_markers.py").to_s, image_path.to_s)
      raise ScanFailed, "exit #{status.exitstatus}: #{err.presence || "(no message)"}" unless status.success?

      out.split.map(&:to_i).uniq
    rescue SystemCallError => e
      raise ScanFailed, e.message
    end
  end
end
