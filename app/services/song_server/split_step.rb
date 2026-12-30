# frozen_string_literal: true

module SongServer
  # One short step of splitting a playlist's songs into stems: asks how the songs on the GPU are doing, hands over new
  # ones first so the GPU never waits for us, then stores what is finished.
  class SplitStep < ApplicationService
    # One song on the GPU and one ready to go.
    IN_FLIGHT = 2
    # With finished songs that are still to be stored.
    MAX_OPEN = 4
    # Every attempt to start a GPU can cost minutes, so two failed ones in a row end the run (SongServerJob).
    NO_GPU_WEIGHT = 2

    # `next_step` is :again, :wait, :drain or :done. `reason` says why there was no GPU.
    Result = Struct.new(:next_step, :succeeded, :failed, :reason)

    def initialize(playlist, client: Client.new, failures_left: nil)
      @playlist = playlist
      @client = client
      @failures_left = failures_left
      @result = Result.new(:wait, 0, 0)
    end

    def call
      pending = splitting
      finished, running = check(pending)
      # Stop feeding the queue before the job's failure cutoff, then collect
      # any work already paid for before releasing the runtime.
      at_limit = @failures_left && finished.empty? && result.failed >= @failures_left
      hand_over([IN_FLIGHT - running, MAX_OPEN - running - finished.size].min) unless at_limit || result.reason
      release_early(finished)
      store_all(finished)

      if splitting.none? && waiting.none?
        result.next_step = :done
        client.stop_if_idle if pending.any? && !@released
      elsif at_limit && splitting.any?
        result.next_step = :drain
      end
      result
    end

    private

    attr_reader :playlist, :client, :result

    def splitting = playlist.tracks.where(stems_status: "splitting").order(:position, :id).to_a
    def waiting = playlist.tracks.where(stems_status: "waiting").order(:position, :id)

    # Returns the finished songs with their answers, and how many are still being worked on.
    def check(tracks)
      states = tracks.filter_map { |track| (state = state_of(track)) && [track, state] }
      no_gpu = states.find { |_, state| state["status"] == "error" && Problem.no_gpu?(state["error"]) }
      states = give_back(states, no_gpu.last["error"]) if no_gpu
      failed, states = states.partition { |_, state| state["status"] == "error" }
      failed.each do |track, state|
        fail_track(track, state["error"].presence || "Splitting failed")
        client.delete(track.stems_job)
      end
      finished, running = states.partition { |_, state| state["status"] == "done" }
      [finished, running.size]
    end

    def state_of(track)
      client.job(track.stems_job)
    rescue Client::NotFound
      # The relay restarted and forgot the song: hand it over again, but count it, so this cannot go round forever.
      current(track).update_all(stems_status: "waiting", stems_job: nil)
      result.failed += 1
      nil
    end

    # No GPU could be started, which is not the song's fault. It and the ones still queued at the relay wait for the
    # next attempt, so the relay does not go on trying for each of them.
    def give_back(states, reason)
      back, rest = states.partition { |_, state| Problem.no_gpu?(state["error"]) || state["relay"] }
      back.each do |track, _|
        client.delete(track.stems_job)
        current(track).update_all(stems_status: "waiting", stems_job: nil)
      end
      result.failed += NO_GPU_WEIGHT
      result.reason = reason
      rest
    end

    def hand_over(room)
      waiting.limit([room, 0].max).each do |track|
        Dir.mktmpdir do |dir|
          flac = File.join(dir, "song.flac")
          source = track.separation_source
          raise Audio::Error, "Missing source audio" unless source.attached?

          source.open { |file| Audio.flac(file.path, to: flac) }
          next unless track.reload.stems_status == "waiting"

          job = client.start_split(flac, title: track.display_name)
          claimed = playlist.tracks.where(id: track.id, stems_status: "waiting")
                            .update_all(stems_status: "splitting", stems_job: job, stems_error: nil)
          client.delete(job) if claimed.zero?
        end
      rescue Audio::Error, ActiveStorage::Error => e
        fail_track(track, e.message)
      end
    end

    # Downloading and mixing takes a while. Once every stem is safe in Drive the GPU is not needed for it.
    def release_early(finished)
      return if finished.empty? || waiting.exists? || splitting.size > finished.size
      return unless finished.all? { |_, state| (state["stems"].to_a - state["drive_files"].to_h.keys).empty? }

      @released = client.stop_if_idle == "stopped"
    end

    def store_all(finished)
      finished.each_with_index do |(track, state), index|
        # Look after the GPU between two songs while there is more for it to do.
        return result.next_step = :again if index.positive? && waiting.exists?

        store(track, state)
      end
    end

    def store(track, state)
      job = track.stems_job
      result.succeeded += 1 if StemPack.call(track, state, client: client)
      client.delete(job)
    rescue Audio::Error, ActiveStorage::FileNotFoundError => e
      fail_track(track, e.message, count: false)
      client.delete(job)
    end

    def current(track)
      playlist.tracks.where(id: track.id, stems_status: track.stems_status, stems_job: track.stems_job)
    end

    def fail_track(track, message, count: true)
      current(track).update_all(stems_status: "failed", stems_job: nil, stems_error: Problem.explain(message).truncate(250), updated_at: Time.current)
      result.failed += 1 if count
    end
  end
end
