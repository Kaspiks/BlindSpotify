# frozen_string_literal: true

require "open3"

module SongServer
  # Cuts and mixes sound with ffmpeg.
  module Audio
    class Error < StandardError; end
    class SparseMix < Error; end

    # Existing link imports use a minute. File imports send the complete song.
    EXCERPT_SECONDS = 60
    # What is kept and played in the game.
    CLIP_SECONDS = 30
    # What the action cards can turn up, down or off (app/javascript/live_room/tv/cards.ts), and the song server's stems
    # each one is made of.
    LAYERS = {
      "drums" => %w[kick snare hats drums],
      "bass" => %w[bass],
      "guitar" => %w[guitar],
      "melody" => %w[piano other],
      "vocals" => %w[vocals backing_vocals]
    }.freeze
    AUDIBLE_DB = -45.0
    SILENCE_DB = -120.0
    # Taking out a layer that plays for less of the clip than this would not be noticed.
    MIN_AUDIBLE_SHARE = 0.15

    module_function

    # The loudest minute of a song, as an MP3.
    def excerpt(song, to:)
      start = best_start(levels(song).map { |db| power(db) }, EXCERPT_SECONDS)
      run("-ss", start, "-t", EXCERPT_SECONDS, "-i", song, "-vn", "-map_metadata", "-1", *mp3("256k"), to)
    end

    # The loudest half minute, as an MP3.
    def clip(excerpt, to:, start: nil)
      start ||= best_start(levels(excerpt).map { |db| power(db) }, CLIP_SECONDS)
      run("-ss", start, "-t", CLIP_SECONDS, "-i", excerpt, "-vn", "-map_metadata", "-1", "-af", fades, *mp3("160k"), to)
    end

    def flac(source, to:)
      run("-i", source, "-map", "0:a:0", "-map_metadata", "-1", "-ar", 44_100, "-ac", 2, "-c:a", "flac", to)
    end

    # Mixes separated stems ({ "kick" => path, … }) into the game's layers, all cut at the same place so they play in
    # sync. Returns { "drums" => path, … }. A layer that is mostly silent joins another, so the song stays complete.
    def layers(stems, dir:)
      grouped = LAYERS.transform_values { |names| stems.values_at(*names).compact }.reject { |_, paths| paths.empty? }
      volumes = StemWork.map(stems.values.uniq) { |path| [path, levels(path)] }.to_h
      heard = grouped.transform_values { |paths| loudest(volumes.values_at(*paths)) }
      seconds = heard.values.map(&:size).max.to_i
      together = Array.new(seconds) { |i| heard.values.count { |levels| audible?(levels[i]) }.to_f }
      start = best_start(together, CLIP_SECONDS)

      full, sparse = grouped.keys.partition do |name|
        window = heard[name][start, CLIP_SECONDS].to_a
        window.any? && window.count { |db| audible?(db) } >= window.size * MIN_AUDIBLE_SHARE
      end
      raise SparseMix, "Could not hear separate instruments in this song" if full.size < 2

      yield start if block_given?
      host = full.include?("melody") ? "melody" : full.first
      full.to_h do |name|
        paths = grouped[name]
        paths += sparse.flat_map { |other| grouped[other] } if name == host
        path = File.join(dir, "#{name}.mp3")
        mix(paths, start: start, to: path)
        [name, path]
      end
    end

    # The 30s highlight is pre-rendered. Other lengths start at the beginning.
    def playback(file, seconds, start: nil)
      return file.download if (seconds == CLIP_SECONDS && start.nil?) || (seconds.zero? && file.filename.extension == "mp3")

      file.open do |source|
        limit = seconds.zero? ? [] : ["-t", seconds]
        codec = file.filename.extension == "mp3" ? ["-c:a", "copy"] : mp3("192k")
        offset = start ? ["-ss", start] : []
        run(*offset, "-i", source.path, *limit, "-map_metadata", "-1", *codec, "-f", "mp3", "pipe:1").b
      end
    end

    def sum(paths, to:)
      inputs = paths.flat_map { |path| ["-i", path] }
      run(*inputs, "-map_metadata", "-1", "-filter_complex", "amix=inputs=#{paths.size}:normalize=0", *mp3("192k"), to)
    end

    # The stems that are heard for at least a second. A card for a silent one would change nothing. Measured at full
    # quality: hi-hats are mostly above what `levels` hears at its usual rate.
    def heard(stems)
      loud = StemWork.map(stems.to_a) do |name, path|
        [name, levels(path, rate: 44_100, channels: "stereo").any? { |db| audible?(db) }]
      end.to_h
      stems.select { |name, _| loud[name] }
    end

    # TV keeps the five groups for cards and visuals, but can change the
    # individual instruments inside a group without another server round trip.
    def full_parts(stems, dir:)
      StemWork.map(stems.to_a) do |name, source|
        file = Pathname.new(dir).join("part-#{name}.mp3")
        run("-i", source, "-map_metadata", "-1", *mp3("128k"), file)
        file
      end
    end

    # Loudness of each second in dB.
    def levels(path, rate: 8_000, channels: "mono")
      out = run("-i", path, "-vn", "-af",
                "aformat=sample_rates=#{rate}:channel_layouts=#{channels},asetnsamples=#{rate}," \
                "astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-",
                "-f", "null", "-")
      out.scan(/RMS_level=(\S+)/).map { |(value)| value.match?(/\A-?\d/) ? value.to_f : SILENCE_DB }
    end

    # Where the best stretch of `length` seconds starts, given a value for each second.
    def best_start(values, length)
      return 0 if values.size <= length

      (0..values.size - length).max_by { |i| [values[i, length].sum.round(9), -i] }
    end

    def mix(paths, start:, to:)
      inputs = paths.flat_map { |path| ["-ss", start, "-t", CLIP_SECONDS, "-i", path] }
      run(*inputs, "-map_metadata", "-1", "-filter_complex", "amix=inputs=#{paths.size}:normalize=0,#{fades}", *mp3("128k"), to)
    end

    # Short fades hide the seam when the clip loops.
    def fades = "afade=t=in:d=0.05,afade=t=out:st=#{CLIP_SECONDS - 0.3}:d=0.3"

    def mp3(bitrate) = ["-ar", 44_100, "-ac", 2, "-c:a", "libmp3lame", "-b:a", bitrate]

    def loudest(levels) = Array.new(levels.map(&:size).max.to_i) { |i| levels.filter_map { |l| l[i] }.max }

    def audible?(level) = level.present? && level > AUDIBLE_DB

    def power(level) = 10**(level / 10.0)

    def run(*args)
      out, err, status = Open3.capture3("ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", *args.map(&:to_s))
      raise Error, "ffmpeg: #{err.lines.last.to_s.strip.presence || 'failed'}" unless status.success?

      out
    rescue Errno::ENOENT
      raise Error, "ffmpeg is not installed"
    end
  end
end
