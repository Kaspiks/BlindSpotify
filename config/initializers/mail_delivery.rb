# frozen_string_literal: true

# The mail service is sometimes away for a moment. Try again for about ten minutes before giving up.
Rails.application.config.to_prepare do
  ActionMailer::MailDeliveryJob.retry_on(
    Net::OpenTimeout, Net::ReadTimeout, Net::SMTPServerBusy, SocketError, Errno::ECONNREFUSED, Errno::ECONNRESET, EOFError,
    wait: :polynomially_longer, attempts: 6
  )
end

# The arguments hold the links that verify an address or reset a password, which do not belong in the log.
Rails.application.config.to_prepare do
  ActionMailer::MailDeliveryJob.log_arguments = false
  # Like LastingJob: somebody waiting for a link should get it even if the server restarts in between.
  ActionMailer::MailDeliveryJob.queue_adapter = :solid_queue if ENV["SOLID_QUEUE_IN_PUMA"].present?
end
