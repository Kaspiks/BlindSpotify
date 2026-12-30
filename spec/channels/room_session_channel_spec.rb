# frozen_string_literal: true

require "rails_helper"

RSpec.describe RoomSessionChannel, type: :channel do
  let(:room) { create(:room) }
  let(:player) { create(:room_participant, room: room) }
  let(:tv_token) { Rooms::ChannelToken.generate(room: room, role: "tv") }
  let(:player_token) { Rooms::ChannelToken.generate(room: room, role: "player", participant: player) }
  let(:everyone) { "room_session:#{room.code}" }
  let(:tv_only) { "room_session:#{room.code}:tv" }

  def send_message(type, payload)
    subscription.receive({ "type" => type, "payload" => payload })
  end

  describe "the TV" do
    before { subscribe(code: room.code, token: tv_token) }

    it "turns the room into a TV game and hears the phones" do
      expect(subscription).to have_stream_from(everyone)
      expect(subscription).to have_stream_from(tv_only)
      expect(room.reload).to be_tv_mode
    end

    it "publishes the game to everyone" do
      expect { send_message("tv_state", { "seq" => 1 }) }
        .to have_broadcasted_to(everyone).with("type" => "tv_state", "payload" => { "seq" => 1 })
    end

    it "removes a player of this room only" do
      other = create(:room_participant)
      send_message("remove_player", { "player_id" => "p_#{player.id}" })
      send_message("remove_player", { "player_id" => "p_#{other.id}" })

      expect(RoomParticipant.exists?(player.id)).to be(false)
      expect(RoomParticipant.exists?(other.id)).to be(true)
    end
  end

  describe "somebody who only knows the room code" do
    it "hears the game but cannot change it" do
      subscribe(code: room.code)
      expect { send_message("game_state", { "round" => 9 }) }.not_to have_broadcasted_to(everyone)
      expect { send_message("play_track", { "track_id" => create(:track).id }) }.not_to have_broadcasted_to(everyone)
    end
  end

  describe "a phone in a TV game" do
    before do
      room.update!(tv_mode: true)
      subscribe(code: room.code, token: player_token)
    end

    it "does not hear what other phones send" do
      expect(subscription).not_to have_stream_from(tv_only)
    end

    it "sends actions to the TV under its own id" do
      expect { send_message("tv_intent", { "kind" => "submit_guess", "text" => "Africa", "by" => "p_1" }) }
        .to have_broadcasted_to(tv_only).with(
          "type" => "tv_intent",
          "player_id" => "p_#{player.id}",
          "payload" => { "kind" => "submit_guess", "text" => "Africa" }
        )
    end

    it "rejects unrestricted mix commands" do
      expect { send_message("tv_intent", { "kind" => "mix", "command" => "restore" }) }
        .not_to have_broadcasted_to(tv_only)
    end

    it "forwards a single stem card to the TV with the signed player id" do
      change = { "kind" => "play_card", "card" => "remove_stem", "stem" => "drums", "part" => "kick", "round" => 1 }
      expect { send_message("tv_intent", change.merge("by" => "p_other")) }
        .to have_broadcasted_to(tv_only).with(
          "type" => "tv_intent", "player_id" => "p_#{player.id}", "payload" => change.transform_values(&:to_s)
        )
    end

    it "sends where it puts a card in the timeline" do
      expect { send_message("tv_intent", { "kind" => "lock_in", "slot" => 2, "text" => "Africa", "year" => 1982 }) }
        .to have_broadcasted_to(tv_only).with(
          "type" => "tv_intent",
          "player_id" => "p_#{player.id}",
          "payload" => { "kind" => "lock_in", "slot" => "2", "text" => "Africa", "year" => "1982" }
        )
    end

    it "cannot publish game state or send unknown actions" do
      expect do
        send_message("tv_state", { "seq" => 99 })
        send_message("game_state", { "room" => {} })
        send_message("tv_intent", { "kind" => "give_me_points" })
      end.not_to(have_broadcasted_to(everyone))
      expect { send_message("tv_intent", { "kind" => "give_me_points" }) }.not_to have_broadcasted_to(tv_only)
    end

    it "is ignored after being removed" do
      player.destroy!
      expect { send_message("tv_intent", { "kind" => "claim_steal" }) }.not_to have_broadcasted_to(tv_only)
    end
  end

  it "ignores actions without a valid token" do
    room.update!(tv_mode: true)
    foreign = Rooms::ChannelToken.generate(room: create(:room), role: "tv")

    [nil, "nonsense", foreign].each do |token|
      subscribe(code: room.code, token: token)
      expect(subscription).not_to have_stream_from(tv_only)
      expect { send_message("tv_state", {}) }.not_to have_broadcasted_to(everyone)
      expect { send_message("tv_intent", { "kind" => "hello" }) }.not_to have_broadcasted_to(tv_only)
    end
  end

  it "still relays game state between phones when there is no TV" do
    subscribe(code: room.code, token: player_token)
    expect { send_message("game_state", { "room" => {} }) }.to have_broadcasted_to(everyone)
    expect(room.reload).not_to be_tv_mode
  end
end
