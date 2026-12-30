# frozen_string_literal: true

# Imports a playlist and splits its songs into stems, one short step at a time. Everything needed to go on is in
# the database, so a run lost in a restart can be picked up again with `start`.
class SongServerJob < ApplicationJob
  queue_as :default

  POLL = 5.seconds
  RETRY = 20.seconds
  # About five minutes without an answer.
  MAX_MISSES = 15
  # Every song costs GPU time, so stop when nothing works instead of trying the whole playlist.
  MAX_FAILURES_IN_A_ROW = 3

  def self.start(playlist)
    run = SecureRandom.hex(8)
    playlist.update!(song_server_run: run, song_server_seen_at: Time.current, song_server_error: nil)
    perform_later(playlist.id, run)
  end

  def perform(playlist_id, run, misses = 0, failures = 0)
    playlist = Playlist.find_by(id: playlist_id)
    return unless playlist && playlist.song_server_run == run

    playlist.update!(song_server_seen_at: Time.current)
    if playlist.completed?
      split(playlist, run, failures)
    else
      step = playlist.full_song_import? ? SongServer::FullSongImportStep : SongServer::ImportStep
      delay = step.call(playlist) == :wait ? POLL : 0
      go_on(playlist, run, delay) if playlist.song_server_run == run
    end
  rescue SongServer::Client::Unavailable => e
    misses + 1 >= MAX_MISSES ? stop(playlist, e.message) : go_on(playlist, run, RETRY, misses + 1, failures)
  rescue StandardError => e
    Rails.logger.error "[SongServerJob] playlist #{playlist_id}: #{e.class}: #{e.message}\n#{e.backtrace.first(5).join("\n")}"
    stop(playlist, e.is_a?(SongServer::Client::Error) ? e.message : "Something went wrong (#{e.class.name.demodulize}).")
  end

  private

  def split(playlist, run, failures)
    result = SongServer::SplitStep.call(playlist, failures_left: MAX_FAILURES_IN_A_ROW - failures)
    failures = result.succeeded.positive? ? 0 : failures + result.failed
    if result.next_step == :done
      Playlist.where(id: playlist.id, song_server_run: run).update_all(song_server_run: nil)
    elsif failures >= MAX_FAILURES_IN_A_ROW && result.next_step != :drain
      stop(playlist, result.reason || playlist.tracks.where(stems_status: "failed").order(updated_at: :desc).pick(:stems_error))
      SongServer::Client.new.stop_if_idle
    else
      go_on(playlist, run, result.next_step == :again ? 0 : POLL, 0, failures)
    end
  end

  def go_on(playlist, run, wait, misses = 0, failures = 0)
    self.class.set(wait: wait).perform_later(playlist.id, run, misses, failures)
  end

  def stop(playlist, message)
    return unless playlist

    Rails.logger.warn "[SongServer] Playlist #{playlist.id} stopped: #{message}" if message
    message = SongServer::Problem.explain(message)
    run = playlist.song_server_run
    playlist.with_lock do
      next unless run && playlist.song_server_run == run

      playlist.fail_import!(message) unless playlist.completed?
      playlist.update!(song_server_run: nil, song_server_error: message.truncate(250))
    end
  end
end
