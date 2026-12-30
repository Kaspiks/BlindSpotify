# frozen_string_literal: true

# Original audphyo output. Several of these may feed one short game layer.
class TrackStem < ApplicationRecord
  NAMES = SongServer::Audio::LAYERS.values.flatten.freeze

  belongs_to :track
  has_one_attached :audio

  validates :name, inclusion: { in: NAMES }, uniqueness: { scope: :track_id }
  validates :sample_rate, numericality: { only_integer: true, greater_than: 0 }, allow_nil: true
  validates :audio, presence: true

  # The part of the song it belongs to in the game, which gives it its colour.
  def layer
    SongServer::Audio::LAYERS.find { |_, names| names.include?(name) }&.first
  end
end

# == Schema Information
#
# Table name: track_stems
#
#  id              :bigint           not null, primary key
#  name            :string           not null
#  sample_rate     :integer
#  separator_model :string
#  created_at      :datetime         not null
#  updated_at      :datetime         not null
#  track_id        :bigint           not null
#
# Indexes
#
#  index_track_stems_on_track_id_and_name  (track_id,name) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (track_id => tracks.id)
#
