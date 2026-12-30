# frozen_string_literal: true

module Rooms
  # Signed proof of who a RoomSessionChannel subscriber is: the room's TV screen or one of its players.
  # Rendered into the room page, so the channel never has to trust an id sent by a client.
  class ChannelToken
    ROLES = %w[tv player].freeze
    EXPIRES_IN = 2.days

    Identity = Struct.new(:role, :participant_id, keyword_init: true) do
      def tv?
        role == "tv"
      end

      def player?
        role == "player"
      end
    end

    class << self
      def generate(room:, role:, participant: nil)
        raise ArgumentError, "unknown role: #{role}" unless ROLES.include?(role)

        verifier.generate(
          { "room_id" => room.id, "role" => role, "participant_id" => participant&.id },
          expires_in: EXPIRES_IN
        )
      end

      # Returns nil for a missing, expired or tampered token, and for another room's token.
      def verify(token, room:)
        data = verifier.verified(token.to_s)
        return unless data && data["room_id"] == room.id

        Identity.new(role: data["role"], participant_id: data["participant_id"])
      end

      private

      def verifier
        Rails.application.message_verifier("room_channel")
      end
    end
  end
end
