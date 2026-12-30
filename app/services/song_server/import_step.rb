# frozen_string_literal: true

module SongServer
  # One short step of a Spotify import: starts it, or takes the next finished song off the song server.
  # Returns :again (more to do now), :wait (ask again in a moment) or :done.
  class ImportStep < ApplicationService
    def initialize(playlist, client: Client.new)
      @playlist = playlist
      @client = client
    end

    def call
      return start if playlist.song_server_import.blank?

      playlist.start_import! unless playlist.importing?

      state = client.job(playlist.song_server_import)
      raise Client::Error, state["error"].presence || "The import failed" if state["status"] == "error"

      songs = state["tracks"].to_a
      name_playlist(state["playlist"]) if songs.any?
      song = songs[playlist.import_cursor]

      if song && %w[done error].include?(song["status"])
        store(song) if song["status"] == "done"
        playlist.update!(import_cursor: playlist.import_cursor + 1, imported_tracks_count: playlist.import_cursor + 1,
                         import_total: songs.size)
        :again
      elsif song.nil? && state["status"] == "done"
        finish(songs)
      else
        playlist.update!(import_total: songs.size) if songs.any?
        :wait
      end
    rescue Client::NotFound
      playlist.update!(song_server_import: nil)
      raise Client::Error, "The song server restarted during the import. Import again to get the remaining songs."
    end

    private

    attr_reader :playlist, :client

    def start
      job = client.start_import(playlist.spotify_url)
      playlist.update!(song_server_import: job, import_cursor: 0, import_total: nil, imported_tracks_count: 0,
                       import_status: "importing", import_error: nil)
      :wait
    end

    def name_playlist(name)
      playlist.update!(name: name) if name.present? && playlist.name == I18n.t("forms.playlists.importing_name")
    end

    def store(song)
      title = SongDetailsService.clean_title(song["title"])
      return if playlist.tracks.exists?(title: title, artist_name: song["artist"])

      Dir.mktmpdir do |dir|
        full, excerpt, clip = %w[song excerpt clip].map { |name| File.join(dir, "#{name}.mp3") }
        client.download(playlist.song_server_import, song["file"], to: full)
        Audio.excerpt(full, to: excerpt)
        Audio.clip(excerpt, to: clip)
        create_track(song, title, excerpt: excerpt, clip: clip)
      end
    rescue Audio::Error, ActiveRecord::RecordInvalid => e
      # One unusable song must not stop the others; `finish` lists it as missing.
      Rails.logger.warn "[SongServer] could not store #{song['artist']} - #{song['title']}: #{e.message}"
    end

    def create_track(song, title, excerpt:, clip:)
      details = SongDetailsService.call(title: title, artist: song["artists"].to_a.first || song["artist"], duration: song["duration"])
      Track.transaction do
        track = playlist.tracks.new(
          title: title, artist_name: song["artist"], album_name: song["album"].presence,
          duration_seconds: song["duration"], position: song["n"].to_i + 1,
          stems_status: playlist.stems_enabled? ? "waiting" : "none", **details.compact
        )
        track.attach_clip(clip)
        track.excerpt.attach(io: StringIO.new(File.binread(excerpt)), filename: "excerpt.mp3", content_type: "audio/mpeg")
        track.save!
      end
    end

    def finish(songs)
      stored = playlist.tracks.reload.map { |track| [track.title, track.artist_name] }.to_set
      missing = songs.reject { |song| stored.include?([SongDetailsService.clean_title(song["title"]), song["artist"]]) }
      client.delete(playlist.song_server_import)
      playlist.update!(import_status: "completed", song_server_import: nil, import_error: missing_note(missing))
      ::Tracks::EnrichOriginalReleaseYearsJob.perform_later(playlist.id)
      :done
    end

    def missing_note(missing)
      return if missing.empty?

      I18n.t("song_server.missing", count: missing.size, songs: missing.map { |song| "#{song['artist']} – #{song['title']}" }.join(", "))
    end
  end
end
