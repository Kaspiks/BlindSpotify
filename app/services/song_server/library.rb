# frozen_string_literal: true

module SongServer
  # Finds the sound for each song of a Spotify playlist: songs split before and local audphyo packages, which cost no
  # GPU time, then the recordings that came with the import.
  # Only track, package and attachment ids are persisted, never arbitrary file paths.
  class Library
    # Seconds two recordings may differ. A loose match ("… (feat. X)", "… - Radio Edit") has to be nearly the same length.
    SLACK = 15
    LOOSE_SLACK = 3

    # Words in a title that say nothing about which recording it is. Remix, live, acoustic and sped up do, so they stay.
    NOISE = /\b(?:feat|ft|featuring|with|official|lyrics?|audio|video|visuali[sz]er|remaster(?:ed)?|radio edit|single version|album version|mono|stereo|ncs release|\d+k)\b/i

    def self.root
      Pathname.new(ENV.fetch("AUDPHYO_LIBRARY", Rails.root.join("../audphyo/library").to_s))
    end

    def initialize(playlist)
      @exact = Hash.new { |hash, key| hash[key] = [] }
      @loose = Hash.new { |hash, key| hash[key] = [] }
      add_split_songs(playlist)
      self.class.root.glob("*/manifest.json").sort.each { |path| add_package(path) }
      playlist.source_files_attachments.includes(:blob).order(:id).each { |file| add_file(file) }
    end

    def match(song)
      length = song["duration"].to_i
      near = lambda do |item, slack|
        length.zero? || (item["duration"] - length).abs <= (item["track"] ? LOOSE_SLACK : slack)
      end
      found = @exact[key(song)].select { |item| near.call(item, SLACK) } |
              @loose[key(song, loose: true)].select { |item| near.call(item, LOOSE_SLACK) }
      # A recording that still has to be split costs GPU time, so it comes last.
      found.min_by { |item| [item["attachment"] ? 1 : 0, (length - item["duration"]).abs] } || {}
    end

    def self.package(id)
      raise Audio::Error, "Invalid package id" unless id.match?(/\A[a-zA-Z0-9_-]+\z/)

      directory = root.join(id)
      manifest = JSON.parse(directory.join("manifest.json").read)
      names = manifest.fetch("stems").keys
      unless manifest["version"] == 1 && (names - TrackStem::NAMES).empty? && names.size >= 2
        raise Audio::Error, "Unsupported audphyo package"
      end
      paths = names.to_h do |name|
        path = directory.join("#{name}.flac")
        raise Audio::Error, "Missing audphyo stem" unless path.file? && !path.symlink?

        [name, path.to_s]
      end
      [manifest, paths]
    rescue Errno::ENOENT, JSON::ParserError, KeyError
      raise Audio::Error, "Cannot read the audphyo package"
    end

    # "Gold (feat. Lil Wayne) [Remix] (Official Audio) - Kiiara (192k)" → "Gold [Remix]"
    def self.plain_title(title)
      title.sub(/\s+[-–—]\s+[^-–—]*\(\d+k\)\s*\z/i, "")
           .gsub(/\s*[(\[][^()\[\]]*#{NOISE.source}[^()\[\]]*[)\]]/i, "")
           .sub(/\s+[-–—]\s+[^-–—]*#{NOISE.source}[^-–—]*\z/i, "")
           .sub(/\s+(?:feat|ft|featuring)\b.*\z/i, "").strip.presence || title
    end

    private

    # The same song in another of this person's playlists.
    def add_split_songs(playlist)
      Track.joins(:playlist, :full_song_attachment)
           .where(stems_status: "ready", playlists: { user_id: playlist.user_id, full_song_import: true })
           .where.not(playlist_id: playlist.id).order(:id).each do |track|
        add(track.artist_name, track.title, "track" => track.id, "duration" => track.duration_seconds.to_i)
      end
    end

    def add_package(path)
      return if path.symlink? || path.dirname.symlink?

      data = JSON.parse(path.read)
      artist, title = data.values_at("artist", "title")
      artist, title = title.to_s.split(/\s+[-–—]\s+/, 2) if artist.blank?
      return if data["version"] != 1

      add(artist, title, "package" => path.dirname.basename.to_s, "duration" => data["duration_s"].to_f.ceil)
    rescue JSON::ParserError, Errno::ENOENT
      Rails.logger.warn "[SongServer] Skipping an unreadable audphyo manifest"
    end

    def add_file(file)
      file.open do |io|
        info = SourceFile.new(file.filename.to_s, io.path).attributes
        add(info[:artist_name], info[:title],
            "attachment" => file.id, "duration" => info[:duration_seconds], "year" => info[:release_year])
      end
    rescue Audio::Error, ActiveStorage::FileNotFoundError => e
      Rails.logger.warn "[SongServer] Skipping #{file.filename}: #{e.message}"
    end

    def add(artist, title, item)
      return if artist.blank? || title.blank?

      song = { "artist" => artist, "title" => title }
      @exact[key(song)] << item
      @loose[key(song, loose: true)] << item
    end

    def key(song, loose: false)
      title = loose ? self.class.plain_title(song["title"].to_s) : song["title"].to_s
      [song["artist"].to_s.split(",").first.to_s, title].map do |text|
        plain = text.unicode_normalize(:nfkd).gsub(/\p{M}/, "").downcase
        # A name made only of signs has to match as it is.
        plain.gsub(/[^\p{L}\p{N}]/, "").presence || plain.strip
      end
    end
  end
end
