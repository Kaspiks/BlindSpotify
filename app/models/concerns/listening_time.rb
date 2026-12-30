# frozen_string_literal: true

module ListeningTime
  extend ActiveSupport::Concern

  OPTIONS = [10, 15, 30, 45, 60, 90, 120, 0].freeze

  included do
    validates :listen_seconds, inclusion: { in: OPTIONS }
  end

  def listening_time(track)
    return unless playlist&.full_song_import? && track.playlist_id == playlist.id

    length = track.duration_seconds.to_i
    return length if listen_seconds.zero?

    length.positive? ? [listen_seconds, length].min : listen_seconds
  end
end
