# frozen_string_literal: true

# A tester demo: one whole song, in its separate parts. There can be several, and each can be switched off.
# Who may open them is the permission "demo.play", which groups get like any other (docs/access.md).
class SongDemo < ApplicationRecord
  PERMISSION = "demo.play"
  # The parts are 128 kbit/s MP3s.
  BYTES_PER_SECOND = 16_000

  belongs_to :track, optional: true

  normalizes :note, with: ->(note) { note.to_s.squish }
  validates :note, length: { maximum: 300 }
  validates :track_id, uniqueness: true, allow_nil: true
  validate :song_can_be_mixed, if: -> { enabled? || new_record? || track_id_changed? }

  scope :newest_first, -> { order(id: :desc) }
  scope :with_sound, -> { includes(track: { full_layers_attachments: :blob, layers_attachments: :blob }) }

  # What testers can choose from right now, always in the same order.
  def self.playing
    where(enabled: true).with_sound.order(:id).select(&:playable?)
  end

  def self.open_to?(user)
    Access.for(user).can?(PERMISSION)
  end

  # The songs in somebody's own playlists that are split into parts.
  def self.songs_of(user)
    Track.where(stems_status: "ready").joins(:playlist).where(playlists: { user_id: user.id })
  end

  # Groups whose members may open them.
  def self.groups
    Group.active.where(id: rules.where(effect: %w[allow override]).select(:subject_id))
  end

  def self.rules
    AccessRule.where(subject_type: "Group", permission: Permission.where(code: PERMISSION))
  end

  # Gives the permission to these groups and takes it from all others.
  def self.open_to(groups)
    permission = Permission.find_by!(code: PERMISSION)
    transaction do
      rules.where(effect: %w[allow override]).where.not(subject_id: groups.map(&:id)).destroy_all
      groups.each do |group|
        rule = group.access_rules.find_or_initialize_by(permission: permission)
        rule.update!(effect: "allow") unless rule.effect == "override"
      end
    end
    Access.forget
  end

  # :ready, :off (nothing to play right now) or :closed (not for this person).
  # Administrators can listen before they switch it on.
  def state_for(user)
    decision = Access.for(user).decision(PERMISSION)
    return :closed unless decision.allowed?

    playable? && (enabled? || decision.reason == :admin) ? :ready : :off
  end

  def playing?
    enabled? && playable?
  end

  def playable?
    track.present? && parts.map { |part| part[:name] }.uniq.size >= 2
  end

  # [{ name: "drums", part: "kick", file: "kick" }, …]; a song split long ago has only the five groups.
  def parts
    @parts ||= if track.nil?
      []
    elsif track.round_parts.any?
      track.round_parts.flat_map { |name, parts| parts.map { |part| { name: name, part: part, file: part } } }
    else
      track.layer_names.map { |name| { name: name, part: nil, file: name } }
    end
  end

  # The file of one part, from the first second to the last. The five groups of a song split long ago are a clip.
  def audio(file)
    part = parts.find { |entry| entry[:file] == file }
    return unless part

    part[:part] ? track.round_audio(0, file) : track.layer(file)
  end

  # How long it plays. The page needs it to start a long song before all of it has arrived.
  def seconds
    parts.filter_map { |part| audio(part[:file])&.byte_size }.max.to_i / BYTES_PER_SECOND
  end

  # Changes with the song, so a page that is still open never shows the answer to another one.
  def version
    Digest::SHA256.hexdigest("#{id}/#{track_id}/#{updated_at.to_f}").first(12)
  end

  private

  def song_can_be_mixed
    @parts = nil
    errors.add(:track, track ? :not_split : :missing) unless playable?
  end
end

# == Schema Information
#
# Table name: song_demos
#
#  id                                                     :bigint           not null, primary key
#  enabled                                                :boolean          default(FALSE), not null
#  note(A few words from the owner, shown above the song) :string           default(""), not null
#  created_at                                             :datetime         not null
#  updated_at                                             :datetime         not null
#  track_id                                               :bigint
#
# Indexes
#
#  index_song_demos_on_track_id  (track_id)
#
# Foreign Keys
#
#  fk_rails_...  (track_id => tracks.id) ON DELETE => nullify
#
