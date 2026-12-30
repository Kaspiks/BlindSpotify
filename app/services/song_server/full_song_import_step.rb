# frozen_string_literal: true

module SongServer
  # Freeze Spotify order and matches before processing. Resume at the last
  # committed position even if the playlist changes or the worker restarts.
  class FullSongImportStep < ApplicationService
    def initialize(playlist)
      @playlist = playlist
      @run = playlist.song_server_run
      @position = playlist.import_cursor + 1
    end

    def call
      return prepare unless playlist.import_manifest
      return finish if position > playlist.import_total

      song = playlist.import_manifest.fetch(position - 1)
      track = playlist.tracks.find_by(position: position)
      return advance if track && (!song["package"] || track.stems_status == "ready")

      return advance(track: share(song)) if song["track"]

      Dir.mktmpdir do |dir|
        if song["package"]
          manifest, stems = Library.package(song["package"])
          full = File.join(dir, "full.mp3")
          unless track
            Audio.sum(stems.values, to: full)
            track = build(song, full, dir)
            return :done unless commit_position { track.save! }
          end
          state = { "model" => manifest["separator"], "sample_rate" => manifest["sample_rate"] }
          StemPack.call(track, state, paths: stems)
          advance
        elsif song["attachment"]
          attachment = playlist.source_files_attachments.find(song["attachment"])
          attachment.open do |file|
            source = SourceFile.new(attachment.filename.to_s, file.path)
            advance(track: build(song, source.extract(dir), dir))
          end
        elsif playlist.song_server_import
          import_recording(song, dir)
        else
          advance(error: missing(song))
        end
      end
    rescue Client::NotFound
      restart_import
    rescue Audio::Error, ActiveRecord::RecordInvalid, ActiveRecord::RecordNotFound, ActiveStorage::FileNotFoundError => e
      if track&.persisted?
        track.update!(stems_status: "failed", stems_error: e.message.truncate(250))
        advance
      else
        advance(error: missing(song, e.message.truncate(180)))
      end
    end

    private

    attr_reader :playlist, :position, :run

    def client = @client ||= Client.new

    def prepare
      if playlist.song_server_import
        state = import_state
        return :wait if state["tracks"].blank? && state["status"] != "done"

        title = state["playlist"]
        songs = state["tracks"].to_a.first(100).map do |item|
          song = item.slice("artist", "title", "duration")
          # A finished job is immutable. Avoid polling the full list again for each song.
          song["result"] = item.slice("n", "file", "status") if state["status"] == "done"
          song
        end
        fail_import("Spotify returned no songs") if songs.empty?
      elsif (job = start_import)
        claimed = commit_position do
          next false if playlist.song_server_import || playlist.import_manifest

          playlist.update!(song_server_import: job, import_status: "importing", import_error: nil)
        end
        client.delete(job) unless claimed
        return :wait
      else
        title, songs = SpotifyList.call(playlist.spotify_url)
      end

      library = Library.new(playlist)
      manifest = songs.map { |song| song.merge(library.match(song)) }
      playlist.with_lock do
        next :done unless playlist.song_server_run == run && !playlist.import_manifest

        playlist.name = title if title.present? && playlist.name == I18n.t("forms.playlists.importing_name")
        playlist.update!(import_manifest: manifest, import_status: "importing", import_total: songs.size, import_error: nil)
        :again
      end
    end

    def start_import
      client.start_import(playlist.spotify_url, library_owner: playlist.user_id)
    end

    def import_state
      state = client.job(playlist.song_server_import)
      fail_import("The relay could not import this Spotify playlist") if state["status"] == "error"

      state
    end

    def fail_import(message)
      job = playlist.song_server_import
      if commit_position { playlist.update!(song_server_import: nil, import_manifest: nil) }
        client.delete(job)
      end
      raise Client::Error, message
    end

    def import_recording(song, dir)
      if song["result"]
        item = song.merge(song["result"])
      else
        state = import_state
        item = state["tracks"].to_a[position - 1]
        return :wait if state["status"] != "done" && !%w[done error].include?(item&.dig("status"))
      end
      return advance(error: missing(song)) unless item && item["status"] == "done"

      # On resume, never attach audio for a different version or a reordered playlist.
      index = position - 1
      unless item["n"] == index && item["file"] == format("%03d.mp3", index) &&
             item.values_at("artist", "title", "duration") == song.values_at("artist", "title", "duration")
        return advance(error: missing(song, "The playlist changed"))
      end

      path = File.join(dir, "recording.mp3")
      client.download(playlist.song_server_import, item["file"], to: path)
      source = SourceFile.new("#{song['artist']} - #{song['title']}.mp3", path)
      seconds = source.attributes.fetch(:duration_seconds)
      if song["duration"].to_i.positive? && (seconds - song["duration"]).abs > Library::SLACK
        return advance(error: missing(song, "Recording length differs from Spotify"))
      end

      advance(track: build(song, source.extract(dir), dir))
    end

    def restart_import
      # Audphyo expires idle jobs. Keep the saved cursor and verify each remaining track.
      job = start_import
      raise Client::Error, "The relay lost this import. Reconnect its recording library." unless job

      claimed = commit_position do
        manifest = playlist.import_manifest&.map { |song| song.except("result") }
        playlist.update!(song_server_import: job, import_manifest: manifest)
      end
      client.delete(job) unless claimed
      raise Client::Unavailable, "The relay lost the import job. Retrying."
    end

    def build(song, full, dir)
      clip = File.join(dir, "clip.mp3")
      Audio.clip(full, to: clip)
      title = SongDetailsService.clean_title(song["title"])
      details = SongDetailsService.call(title: title, artist: song["artist"].split(",").first, duration: song["duration"])
      track = playlist.tracks.build(title: title, artist_name: song["artist"], release_year: song["year"],
                                    duration_seconds: song["duration"], position: position, stems_status: "waiting",
                                    **details.compact)
      track.attach_clip(clip)
      track.full_song.attach(Pathname.new(full))
      track
    end

    def share(song)
      other = Track.joins(:playlist).find_by!(id: song["track"], stems_status: "ready", playlists: { user_id: playlist.user_id })
      known = other.slice(:title, :artist_name, :album_name, :album_cover_url, :release_year, :isrc, :duration_seconds,
                          :deezer_id, :deezer_album_id)
      if other.album_cover_url.blank?
        details = SongDetailsService.call(title: other.title, artist: other.artist_name.split(",").first, duration: other.duration_seconds)
        known = known.merge(details) { |_, old, new| old.presence || new }
      end
      playlist.tracks.build(known.merge(position: position)).tap { |track| track.share_sound_of(other) }
    end

    def missing(song, reason = nil)
      ["#{song['artist']} – #{song['title']}", ("(#{reason})" if reason)].compact.join(" ")
    end

    def commit_position
      playlist.with_lock do
        next false unless playlist.song_server_run == run && playlist.import_cursor == position - 1

        yield
      end
    end

    def advance(track: nil, error: nil)
      commit_position do
        track&.save!
        playlist.update!(import_status: "importing", import_cursor: position, imported_tracks_count: position,
                         import_error: [playlist.import_error, error].compact.join("\n").presence)
      end
      :again
    end

    def finish
      job = playlist.with_lock do
        next unless playlist.song_server_run == run

        id = playlist.song_server_import
        playlist.song_server_import = nil

        if playlist.tracks.exists?
          playlist.update!(import_status: "completed", import_manifest: nil)
          ::Tracks::EnrichOriginalReleaseYearsJob.perform_later(playlist.id)
        else
          playlist.update!(import_status: "failed", song_server_run: nil, import_manifest: nil, import_cursor: 0,
                           imported_tracks_count: 0)
        end
        playlist.source_files.purge_later
        id
      end
      client.delete(job) if job.present?
      :done
    end
  end
end
