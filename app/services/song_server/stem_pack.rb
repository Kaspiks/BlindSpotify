# frozen_string_literal: true

module SongServer
  # Keep lossless outputs separate from the short mixes served to the game.
  class StemPack < ApplicationService
    def initialize(track, state, client: nil, paths: nil)
      @paths = paths
      @track = track
      @job = track.stems_job
      @state = state
      @client = client
      @blobs = {}
      @warnings = Array(state["warnings"]).dup
    end

    def call
      Dir.mktmpdir do |dir|
        paths = @paths || download(dir)
        layers = highlight(paths, dir)
        # Upload large files one at a time, outside the row lock.
        paths.each do |name, path|
          File.open(path, "rb") do |io|
            blobs[name] = ActiveStorage::Blob.create_and_upload!(
              io: io, filename: "#{name}.flac", content_type: "audio/flac", identify: false
            )
          end
        end
        if track.playlist.full_song_import?
          @full_layers = Audio.full_parts(Audio.heard(paths), dir: dir)
        end
        publish(layers)
      end
    ensure
      blobs.each_value(&:purge_later) unless @published
    end

    private

    attr_reader :track, :job, :client, :state, :blobs

    def highlight(paths, dir)
      Audio.layers(paths, dir: dir) do |start|
        @start = start
        @clip = File.join(dir, "clip.mp3")
        track.separation_source.open { |source| Audio.clip(source.path, start: start, to: @clip) }
      end
    rescue Audio::SparseMix => e
      # Match the existing preview even when no two groups dominate a highlight.
      if track.playlist.full_song_import?
        track.separation_source.open do |file|
          @start = Audio.best_start(Audio.levels(file.path).map { |db| Audio.power(db) }, Audio::CLIP_SECONDS)
        end
      end
      @warnings << e.message
      {}
    end

    def download(dir)
      names = state["stems"]
      unless names.is_a?(Array) && names.any? && names.uniq == names && (names - TrackStem::NAMES).empty?
        raise Audio::Error, "The song server returned an invalid stem list"
      end

      downloads = StemWork.map(names, limit: 3) do |name|
        filename = "#{name}.flac"
        options = { to: File.join(dir, filename) }
        drive_id = state.dig("drive_files", name)
        options[:drive_id] = drive_id if drive_id.present?
        [name, client.download(job, filename, **options)]
      end
      downloads.to_h
    end

    def publish(layers)
      track.with_lock do
        # Stop or a newer run may have superseded the job during a download.
        expected = @paths ? "waiting" : "splitting"
        next false unless track.stems_status == expected && track.stems_job == job

        track.stems.destroy_all
        blobs.each do |name, blob|
          track.stems.create!(name: name, audio: blob, separator_model: state["model"], sample_rate: state["sample_rate"])
        end
        track.full_layers = @full_layers if @full_layers
        track.attach_layers(layers)
        track.attach_clip(@clip) if @clip
        track.update!(stems_status: "ready", stems_job: nil, stems_error: nil, clip_start_seconds: @start,
                      stems_warnings: @warnings.join("\n").presence)
        true
      end.tap { |saved| @published = saved }
    end
  end
end
