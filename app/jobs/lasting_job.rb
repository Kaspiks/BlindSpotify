# frozen_string_literal: true

# For work that must not get lost when the server restarts. Where Solid Queue runs (SOLID_QUEUE_IN_PUMA, so in
# production) these jobs wait in the database. Elsewhere they run like all others.
class LastingJob < ApplicationJob
  self.queue_adapter = :solid_queue if ENV["SOLID_QUEUE_IN_PUMA"].present?
end
