# frozen_string_literal: true

module Playlists
  # Puts copies of songs that are here already into a playlist. The sound files are shared, not stored twice.
  module CopySongs
    KEPT = %w[deezer_id title artist_name album_name album_cover_url preview_url preview_url_expires_at duration_seconds
              release_year isrc deezer_album_id spotify_uri external_web_url].freeze

    class << self
      # Leaves out songs the playlist has. Returns how many were added.
      def call(playlist, tracks)
        playlist.with_lock do
          here = playlist.tracks.map { |track| same(track) }.to_set
          position = playlist.tracks.maximum(:position).to_i
          added = tracks.select { |track| usable?(playlist, track) && here.add?(same(track)) }
                        .each { |track| copy(playlist, track, position += 1) }
          playlist.update!(imported_tracks_count: playlist.tracks.count)
          added.size
        end
      end

      # The same playlist again, to change without touching the first one.
      def duplicate(playlist, owner:)
        Playlist.transaction do
          other = Playlist.create!(playlist.slice(:description, :genre_id, :image_url, :full_song_import, :stems_enabled, :card_front)
            .merge(name: I18n.t("admin.playlists.copy_name", name: playlist.name), user: owner, shared: false, import_status: "completed"))
          call(other, playlist.tracks.ordered)
          other.reload
        end
      end

      private

      def same(track) = [track.title.downcase, track.artist_name.downcase]

      # A playlist of whole songs plays whole songs, so a song that is only a clip would stay silent there.
      def usable?(playlist, track)
        !playlist.full_song_import? || track.full_song.attached?
      end

      def copy(playlist, track, position)
        playlist.tracks.build(track.slice(*KEPT).merge(position: position)).tap do |copied|
          copied.share_sound_of(track) if track.clip.attached?
          copied.stems_status = "none" unless copied.stems_status == "ready"
          copied.save!
        end
      end
    end
  end
end
