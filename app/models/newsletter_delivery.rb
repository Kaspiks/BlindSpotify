# frozen_string_literal: true

# One newsletter to one subscriber.
class NewsletterDelivery < ApplicationRecord
  STATUSES = %w[pending sending sent failed skipped].freeze

  belongs_to :campaign, class_name: "NewsletterCampaign"
  belongs_to :subscriber, class_name: "NewsletterSubscriber", optional: true

  validates :status, inclusion: { in: STATUSES }

  scope :open, -> { where(status: %w[pending sending]) }

  # The mail service sends the same key only once within a day, so trying again can never send twice.
  def idempotency_key
    "newsletter/#{Rails.env}/#{id}"
  end

  # Sets a time the first time something happens.
  def happened!(column, at: Time.current)
    self.class.where(id: id, column => nil).update_all(column => at, updated_at: Time.current)
  end
end

# == Schema Information
#
# Table name: newsletter_deliveries
#
#  id            :bigint           not null, primary key
#  attempts      :integer          default(0), not null
#  bounced_at    :datetime
#  claimed_at    :datetime
#  clicked_at    :datetime
#  complained_at :datetime
#  delivered_at  :datetime
#  error         :string
#  opened_at     :datetime
#  sent_at       :datetime
#  status        :string           default("pending"), not null
#  created_at    :datetime         not null
#  updated_at    :datetime         not null
#  campaign_id   :bigint           not null
#  provider_id   :string
#  subscriber_id :bigint
#
# Indexes
#
#  index_newsletter_deliveries_on_campaign_id_and_status         (campaign_id,status)
#  index_newsletter_deliveries_on_campaign_id_and_subscriber_id  (campaign_id,subscriber_id) UNIQUE
#  index_newsletter_deliveries_on_provider_id                    (provider_id)
#  index_newsletter_deliveries_on_subscriber_id                  (subscriber_id)
#
# Foreign Keys
#
#  fk_rails_...  (campaign_id => newsletter_campaigns.id) ON DELETE => cascade
#  fk_rails_...  (subscriber_id => newsletter_subscribers.id) ON DELETE => nullify
#
