# frozen_string_literal: true

# Pattern B: clients subscribe by room code and receive state_json pushes.
# Server is authoritative; clients send actions (e.g. via HTTP), server broadcasts state.
#
# TV mode: the TV screen runs the game. Only a subscriber with a TV token may publish game state, and phones send
# "tv_intent" messages, which are forwarded to the TV alone. The player id on an intent comes from the phone's
# signed token, so a phone cannot act for somebody else.
class RoomSessionChannel < ApplicationCable::Channel
  TV_INTENTS = %w[
    hello start_game next_round finish_game play_again submit_guess claim_steal submit_steal play_card remove_player
    set_mode aim lock_in swap_song buy_card challenge pass
  ].freeze
  INTENT_KEYS = %w[kind text year card stem player_id mode target slot amount round part].freeze
  INTENT_TEXT_LIMIT = 200

  def subscribed
    @room = Room.find_by(code: params[:code])
    return reject unless @room

    @identity = Rooms::ChannelToken.verify(params[:token], room: @room)
    stream_from stream_name
    if tv?
      stream_from tv_stream_name
      @room.update!(tv_mode: true)
    end
    transmit_state
  end

  def unsubscribed
    stop_all_streams
  end

  def receive(data)
    return unless @room

    action = data["type"].to_s
    return receive_from_tv(action, data) if tv?
    # Reloaded because the TV may have been opened after this phone connected.
    return receive_from_phone(action, data) if @room.reload.tv_mode?
    # Knowing the code lets somebody watch. Only people who joined take part.
    return unless joined?

    if action == "game_state"
      ActionCable.server.broadcast(stream_name, data)
      return
    end

    payload = data["payload"] || {}
    Rooms::ApplyRoomActionService.call(room: @room, action: action, payload: payload, connection: self)
  end

  private

  def receive_from_tv(action, data)
    case action
    when "tv_state"
      ActionCable.server.broadcast(stream_name, { "type" => "tv_state", "payload" => data["payload"] })
    when "remove_player"
      remove_player(data.dig("payload", "player_id"))
    end
  end

  def receive_from_phone(action, data)
    return unless action == "tv_intent" && @identity&.player?

    payload = data["payload"]
    return unless payload.is_a?(Hash) && TV_INTENTS.include?(payload["kind"])
    return unless joined?

    intent = payload.slice(*INTENT_KEYS).transform_values { |v| v.to_s.first(INTENT_TEXT_LIMIT) }
    ActionCable.server.broadcast(
      tv_stream_name,
      { "type" => "tv_intent", "player_id" => "p_#{@identity.participant_id}", "payload" => intent }
    )
  end

  def remove_player(player_id)
    participant = @room.room_participants.find_by(id: player_id.to_s.delete_prefix("p_"))
    return unless participant

    participant.destroy!
    Rooms::BroadcastSessionStateService.call(room: @room, event_type: "player_left", by: "p_#{participant.id}")
  end

  def joined?
    @identity&.player? && @room.room_participants.exists?(id: @identity.participant_id)
  end

  def tv?
    @identity&.tv?
  end

  def stream_name
    "room_session:#{@room.code}"
  end

  def tv_stream_name
    "#{stream_name}:tv"
  end

  def transmit_state
    transmit({ "state" => @room.state_snapshot })
  end
end
