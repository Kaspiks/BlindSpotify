# frozen_string_literal: true

class Room < ApplicationRecord
  include ListeningTime

  belongs_to :host, class_name: 'User', optional: true
  belongs_to :current_track, class_name: 'Track', optional: true
  belongs_to :playlist, optional: true
  has_many :room_participants, dependent: :destroy

  validates :code, presence: true, uniqueness: true
  validates :status, inclusion: { in: ->(_) { room_status_values } }
  validates :revealed, inclusion: { in: [true, false] }

  before_validation :generate_code, on: :create
  after_create :set_initial_state_json

  scope :active, -> { where(status: 'active') }

  # Pattern B: session blob for RoomSessionChannel. Server is authoritative.
  def state_snapshot
    Rooms::SessionStateBuilder.call(room: self)
  end

  def sync_state_json!(event_type:, by: nil)
    snapshot = state_snapshot
    self.state_json = snapshot.merge(
      "last_event" => {
        "id" => next_event_id,
        "at" => Time.current.to_i,
        "type" => event_type.to_s,
        "by" => by
      }.compact
    )
    save!
    state_json
  end

  def next_event_id
    (state_json || {}).dig("last_event", "id").to_i + 1
  end

  def self.room_status_values
    ClassificationValues::RoomStatus.ordered.pluck(:value)
  end

  def listener?(user, sid)
    host?(user) || (sid.present? && room_participants.exists?(session_id: sid)) ||
      (user.present? && room_participants.exists?(participant_id: user.id))
  end

  def host?(user)
    return false if user.blank?
    host_id.present? && host_id == user.id
  end

  # Whether others may join. Asked again every time, so it ends when the host may not host any more.
  def open_to_players?
    host.nil? || Access.for(host).can?("online_mode.access")
  end

  # The songs stop when the host loses the playlist, also in the middle of a game.
  def playlist_allowed?
    host.nil? || Access.for(host).playlist?(playlist, :play)
  end

  # The song of an ArUco card, if the host may use its deck.
  def song_on_card(deck_id, position)
    deck = ArucoDeck.find_by(id: deck_id)
    deck.slot_at(position.to_i) if deck && Access.for(host).deck?(deck, :play)
  end

  def full?
    most = Access.for(host).limit(:players_per_room) if host
    most.present? && room_participants.count >= most
  end

  def active?
    status == 'active'
  end

  private

  def generate_code
    return if code.present?
    self.code = Rooms::CodeGenerationService.call
  end

  def set_initial_state_json
    snapshot = state_snapshot
    snapshot["last_event"] = {
      "id" => 1,
      "at" => Time.current.to_i,
      "type" => "room_created",
      "by" => host_id.present? ? "p_#{host_id}" : nil
    }.compact
    update_column(:state_json, snapshot)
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
