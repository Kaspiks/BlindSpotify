# frozen_string_literal: true

# Drops songs nobody waits for any more from the GPU and switches it off, instead of paying until it is idle long enough.
class SongServerReleaseJob < ApplicationJob
  queue_as :default

  def perform(split_jobs)
    return unless SongServer::Client.configured?

    client = SongServer::Client.new
    split_jobs.each { |id| client.delete(id) }
    client.stop_if_idle
  end
end
