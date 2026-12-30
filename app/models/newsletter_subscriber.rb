# frozen_string_literal: true

# Somebody who asked for the newsletter. Nothing is sent before they confirm from their own inbox.
class NewsletterSubscriber < ApplicationRecord
  EMAIL = /\A[^@\s,<>]+@[^@\s,<>]+\.[^@\s,<>]+\z/
  RESEND_AFTER = 5.minutes

  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, presence: true, length: { maximum: 254 }, format: { with: EMAIL }, uniqueness: true

  scope :active, -> { where.not(confirmed_at: nil).where(unsubscribed_at: nil) }

  has_many :deliveries, class_name: "NewsletterDelivery", foreign_key: :subscriber_id, dependent: :nullify, inverse_of: :subscriber

  # The link stops working once used, and after a week.
  generates_token_for(:confirmation, expires_in: 7.days) { [confirmed_at&.to_i, unsubscribed_at&.to_i] }
  generates_token_for(:unsubscribe)

  # Records the wish. Returns the subscriber, with errors if the address makes no sense.
  def self.request(email, source:)
    subscriber = find_or_initialize_by(email: normalize_value_for(:email, email.to_s))
    subscriber.source = source unless subscriber.active?
    subscriber.save
    subscriber
  rescue ActiveRecord::RecordNotUnique
    retry
  end

  def active?
    confirmed_at? && !unsubscribed_at?
  end

  # At most one email every few minutes, so the form cannot be used to flood somebody.
  def send_confirmation
    return if active?

    fresh = self.class.where(id: id).where("confirmation_sent_at IS NULL OR confirmation_sent_at < ?", RESEND_AFTER.ago)
    NewsletterMailer.confirm(self).deliver_later if fresh.update_all(confirmation_sent_at: Time.current) == 1
  end

  def confirm!
    update!(confirmed_at: Time.current, unsubscribed_at: nil, stop_reason: nil)
  end

  # `reason`: "left", "bounced", "complained" or "removed" (by an administrator).
  def unsubscribe!(reason = "left")
    update!(unsubscribed_at: Time.current, stop_reason: reason) unless unsubscribed_at?
  end
end

# == Schema Information
#
# Table name: newsletter_subscribers
#
#  id                                                           :bigint           not null, primary key
#  confirmation_sent_at                                         :datetime
#  confirmed_at                                                 :datetime
#  email                                                        :string           not null
#  source(Where the person asked for it: home, page or sign_up) :string
#  stop_reason                                                  :string
#  unsubscribed_at                                              :datetime
#  created_at                                                   :datetime         not null
#  updated_at                                                   :datetime         not null
#
# Indexes
#
#  index_newsletter_subscribers_on_email  (email) UNIQUE
#
