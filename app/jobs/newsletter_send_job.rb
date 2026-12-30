# frozen_string_literal: true

# Sends one newsletter in short runs. Who still has to get it is in the database, so any run can be the last one.
class NewsletterSendJob < LastingJob
  queue_as :default

  def perform(campaign_id)
    campaign = NewsletterCampaign.find_by(id: campaign_id)
    return unless campaign

    self.class.perform_later(campaign_id) if Newsletters::SendRun.call(campaign) == :more
  end
end
