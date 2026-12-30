# frozen_string_literal: true

module SongServer
  # Read only local, self-contained media. Never accept a manifest or resolve a URL.
  class SourceFile
    FORMATS = {
      ".mp3" => "mp3", ".flac" => "flac", ".wav" => "wav",
      ".m4a" => "mov", ".mp4" => "mov", ".webm" => "matroska"
    }.freeze
    MAX_SECONDS = 12.minutes.to_i

    def initialize(filename, path)
      @filename = filename
      @extension = File.extname(filename).downcase
      @path = path
    end

    def attributes
      info = probe
      duration = info["duration"].to_f
      raise Audio::Error, "Choose a song up to 12 minutes long" unless duration.positive? && duration <= MAX_SECONDS

      tags = info.fetch("tags", {}).transform_keys(&:downcase)
      artist, title = File.basename(@filename, ".*").split(/\s+[-–—]\s+/, 2)
      artist = tags["artist"].presence || (artist if title)
      title = tags["title"].presence || title
      raise Audio::Error, "Add artist and title tags or name the file Artist - Title" if artist.blank? || title.blank?

      year = tags["date"].to_s[/\A\d{4}/]
      { artist_name: artist.strip, title: title.strip, album_name: tags["album"].presence,
        duration_seconds: duration.ceil, release_year: year&.to_i }
    end

    # Strip video, cover art and metadata. Preserve MP3 frames and avoid a
    # lossy encode for lossless audio sources.
    def extract(dir)
      codec, extension = case @extension
      when ".mp3" then [["-c:a", "copy"], "mp3"]
      when ".mp4", ".webm" then [Audio.mp3("320k"), "mp3"]
      else [["-ar", 44_100, "-ac", 2, "-c:a", "flac"], "flac"]
      end
      output = File.join(dir, "full.#{extension}")
      Audio.run(*input, "-map", "0:a:0", "-map_metadata", "-1", "-map_chapters", "-1",
                "-t", MAX_SECONDS, *codec, output)
      output
    end

    private

    def input
      ["-protocol_whitelist", "file", "-f", FORMATS.fetch(@extension), "-i", @path]
    end

    def probe
      out, _, status = Open3.capture3("ffprobe", "-v", "error", *input, "-show_entries",
                                      "format=duration:format_tags=artist,title,album,date", "-of", "json")
      raise Audio::Error, "Could not read the file" unless status.success?

      JSON.parse(out).fetch("format", {})
    rescue Errno::ENOENT
      raise Audio::Error, "ffprobe is not installed"
    end
  end
end
