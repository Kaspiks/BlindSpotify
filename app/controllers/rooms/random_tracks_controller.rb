# frozen_string_literal: true

module Rooms
  # Returns a random track from the room's playlist for online auto-play mode.
  # GET /rooms/:room_id/random_track
  class RandomTracksController < ApplicationController
    skip_before_action :authenticate_user!
    before_action :set_room

    def show
      playlist = @room.playlist
      unless playlist
        render json: { error: "no_playlist" }, status: :unprocessable_entity
        return
      end

      return head :forbidden unless @room.listener?(warden.user(:user), session[:room_participant_sid])

      return render json: { error: "not_allowed" }, status: :forbidden unless @room.playlist_allowed?

      played_ids = played_track_ids_from_params
      playable = playlist.tracks.where.not(preview_url: [nil, ""])
      # The card modes are about the year, so a song without one is of no use there.
      playable = playable.where.not(release_year: nil) if params[:with_year].present?

      # Fall back to any track if all have been played
      track = playable.where.not(id: played_ids).order(Arel.sql("RANDOM()")).first ||
        playable.order(Arel.sql("RANDOM()")).first

      unless track
        render json: { error: "no_tracks" }, status: :not_found
        return
      end

      seconds = @room.listening_time(track)
      layers = if seconds
        # A piano piece has nothing to take away: the TV plays the song itself.
        groups = track.round_parts
        groups = {} if groups.size < 2
        groups.flat_map do |group, parts|
          parts.map { |part| { name: group, part: part, url: room_audio_path(@room, track.token, part) } }
        end
      else
        track.layer_names.map { |name| { name: name, url: track_layer_path(track.token, name) } }
      end
      render json: {
        id: track.id,
        token: track.token,
        title: track.title,
        artist_name: track.artist_name,
        release_year: track.release_year,
        preview_url: seconds ? room_audio_path(@room, track.token) : track_preview_stream_path(track.token),
        listen_seconds: seconds,
        mixer: playlist.song_server? && layers.map { |layer| layer[:name] }.uniq.size >= 2,
        album_cover_url: track.album_cover_url,
        album_name: track.album_name,
        layers: layers
      }
    end

    private

    def set_room
      @room = Room.find(params[:room_id])
    end

    def played_track_ids_from_params
      ids = params[:played_ids].to_s.split(",").map(&:to_i).reject(&:zero?)
      ids.presence || []
    end
  end
end
