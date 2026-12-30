# frozen_string_literal: true

FactoryBot.define do
  factory :room do
    host factory: :user
    status { "active" }

    # Room validates its status against classification values, which are seeds outside of tests.
    before(:create) do
      statuses = Classification.find_by(code: "room_statuses") ||
                 create(:classification, code: "room_statuses", name: "Room statuses")
      ClassificationValue.find_by(classification: statuses, value: "active") ||
        create(:classification_value, classification: statuses, value: "active")
    end
    to_create { |room| room.save! }
  end

  factory :room_participant do
    room
    sequence(:name) { |n| "Player #{n}" }
    session_id { SecureRandom.hex(16) }
  end
end

# == Schema Information
#
# Table name: rooms
#
#  id                                                          :bigint           not null, primary key
#  code                                                        :string           not null
#  listen_seconds(0 plays the whole song)                      :integer          default(30), not null
#  revealed                                                    :boolean          default(FALSE), not null
#  state_json                                                  :jsonb            not null
#  status                                                      :string           default("active"), not null
#  tv_mode(A TV screen runs this game; phones are controllers) :boolean          default(FALSE), not null
#  created_at                                                  :datetime         not null
#  updated_at                                                  :datetime         not null
#  current_track_id                                            :bigint
#  host_id                                                     :bigint
#  playlist_id                                                 :bigint
#
# Indexes
#
#  index_rooms_on_code              (code) UNIQUE
#  index_rooms_on_current_track_id  (current_track_id)
#  index_rooms_on_host_id           (host_id)
#  index_rooms_on_playlist_id       (playlist_id)
#
# Foreign Keys
#
#  fk_rails_...  (current_track_id => tracks.id)
#  fk_rails_...  (host_id => users.id)
#  fk_rails_...  (playlist_id => playlists.id)
#
