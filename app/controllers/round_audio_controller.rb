# frozen_string_literal: true

# The game or room determines the available audio, never a request parameter.
class RoundAudioController < ApplicationController
  include SendsPieces

  skip_before_action :authenticate_user!, only: :room

  def game
    return head :forbidden unless warden.user(:user)

    game = warden.user(:user).games.find(params[:game_id])
    return head :forbidden unless GamePolicy.new(game.user, game).playable?

    track = game.current_track
    return head :not_found unless track && track.token == params[:token]

    play(game, track)
  end

  def room
    room = Room.find(params[:room_id])
    return head :forbidden unless room.listener?(warden.user(:user), session[:room_participant_sid])

    return head :forbidden unless room.playlist_allowed?

    play(room, room.playlist.tracks.find_by!(token: params[:token]))
  end

  private

  def play(context, track)
    return head :not_found unless context.listening_time(track)

    file = track.round_audio(context.listen_seconds, params[:layer])
    return head :not_found unless file

    return send_piece(file) if context.listen_seconds.zero? && piece_wanted?(file)

    start = track.clip_start_seconds.to_i if params[:layer] && context.listen_seconds == SongServer::Audio::CLIP_SECONDS
    audio = SongServer::Audio.playback(file, context.listen_seconds, start: start)
    response.headers["Cache-Control"] = "private, no-store"
    send_data audio, type: "audio/mpeg", disposition: "inline"
  rescue ActiveStorage::FileNotFoundError, SongServer::Audio::Error
    head :not_found
  end
end
