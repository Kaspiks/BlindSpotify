# frozen_string_literal: true

require "concurrent"

module SongServer
  # File and HTTP work only. Keep database writes on the job thread, and
  # finish every writer before the caller can remove the temporary folder.
  module StemWork
    def self.map(items, limit: 2, &work)
      return items.map(&work) if items.size < 2

      pool = Concurrent::FixedThreadPool.new(limit)
      tasks = items.map { |item| Concurrent::Promises.future_on(pool, item, &work) }
      tasks.map(&:value!)
    ensure
      pool&.shutdown
      pool&.wait_for_termination
    end
  end
end
