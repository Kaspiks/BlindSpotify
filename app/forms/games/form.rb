# frozen_string_literal: true

module Games
  class Form < ApplicationModelForm
    self.object_class_name = "Game"

    attr_accessor :playlist_id

    validates :playlist_id, presence: true
    validate :playlist_has_tracks

    def create(attributes)
      self.playlist_id = attributes[:playlist_id]

      # Find and assign playlist before validation
      playlist = playlist_to_play
      object.playlist = playlist if playlist
      object.mode = attributes[:mode] if attributes[:mode].present?
      object.target = attributes[:target] if attributes[:target].present?
      object.listen_seconds = attributes[:listen_seconds] if playlist&.full_song_import? && attributes[:listen_seconds].present?

      object.user.with_lock { !over_limit? && form_and_object_valid? && save }
    end

    def available_playlists_by_genre(user)
      playable(user).includes(:genre, :tracks)
              .where.not(import_status: 'pending')
              .select { |p| p.tracks.any? }
              .group_by(&:genre)
    end

    private

    def playlist_has_tracks
      return if playlist_id.blank?

      playlist = playlist_to_play
      return add_playlist_error unless playlist

      if playlist.tracks.empty?
        errors.add(:playlist_id, :no_tracks)
      elsif object.card_mode? && playlist.tracks.where.not(release_year: nil).count < SoloModes::SONGS_NEEDED.fetch(object.mode, 1)
        errors.add(:playlist_id, :no_years)
      end
    end

    def playlist_to_play
      playable(object.user).find_by(id: playlist_id)
    end

    # Their own playlists and those shared with them. The ones open to everybody are for rooms.
    def playable(user)
      Access.for(user).playlists(:play, everybody: false)
    end

    def over_limit?
      errors.add(:base, :games_per_day, count: Access.for(object.user).limit(:games_per_day)) if Access.for(object.user).limit_reached?(:games_per_day)
    end

    def add_playlist_error
      errors.add(:playlist_id, :not_found)
      false
    end
  end
end
