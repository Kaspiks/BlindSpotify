# frozen_string_literal: true

# Runs every minute (config/recurring.yml): starts newsletters whose time has come and picks up sending that stopped
# half way. Running it twice at once does no harm.
class NewsletterClockJob < LastingJob
  queue_as :default

  def perform
    NewsletterCampaign.due.find_each(&:start!)
    NewsletterCampaign.waiting_for_worker.ids.each { |id| NewsletterSendJob.perform_later(id) }
  end
end
