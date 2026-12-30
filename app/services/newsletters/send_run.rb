# frozen_string_literal: true

module Newsletters
  # Sends a campaign for up to 40 seconds. Returns :more when somebody is still waiting, :later when the mail service
  # asked for a break (the clock goes on then), and :done.
  class SendRun < ApplicationService
    RUN = 40.seconds
    LEASE = 2.minutes
    # A little below the ten requests a second that Resend allows, which the other emails need too.
    PAUSE = Rails.env.test? ? 0 : 0.2
    MAX_ATTEMPTS = 8
    # An email somebody was sending when the server stopped. The key keeps it from going out twice for 24 hours.
    LOST_AFTER = 5.minutes
    KEY_LASTS = 23.hours

    def initialize(campaign)
      @campaign = campaign
    end

    def call
      return :done unless take_lease

      stop_at = Time.current + RUN
      while (delivery = claim)
        outcome = send_to(delivery)
        return outcome if outcome
        return release(:more) if Time.current >= stop_at

        extend_lease
        sleep PAUSE
      end
      finish
    ensure
      row.update_all(lease_until: nil) if @leased
    end

    private

    def row
      NewsletterCampaign.where(id: @campaign.id)
    end

    def take_lease
      now = Time.current
      taken = row.where(status: "sending").where("lease_until IS NULL OR lease_until < ?", now).update_all(lease_until: now + LEASE, retry_at: nil)
      @leased = taken == 1
    end

    def extend_lease
      row.update_all(lease_until: LEASE.from_now)
    end

    # The next one, marked as being sent before anything leaves the house.
    def claim
      return unless row.where(status: "sending").exists?

      NewsletterDelivery.transaction do
        waiting = @campaign.deliveries
        delivery = waiting.where(status: "pending").or(waiting.where(status: "sending", claimed_at: ..LOST_AFTER.ago))
                          .order(:id).lock("FOR UPDATE SKIP LOCKED").first
        delivery&.update!(status: "sending", claimed_at: delivery.claimed_at || Time.current, attempts: delivery.attempts + 1)
        delivery
      end
    end

    def send_to(delivery)
      subscriber = delivery.subscriber
      return skip(delivery) unless subscriber&.active?
      return fail_with(delivery, I18n.t("admin.newsletters.problems.unclear")) if delivery.claimed_at < KEY_LASTS.ago

      id = Postman.call(NewsletterMailer.issue(@campaign, subscriber: subscriber, delivery: delivery), key: delivery.idempotency_key, delivery_id: delivery.id)
      delivery.update!(status: "sent", sent_at: Time.current, provider_id: id, error: nil)
      nil
    rescue Postman::Refused => e
      fail_with(delivery, e.message)
    rescue Postman::Busy => e
      delivery.attempts >= MAX_ATTEMPTS ? fail_with(delivery, e.message) : wait(delivery, (2**delivery.attempts).seconds * 10)
    rescue Postman::LimitReached
      wait(delivery, 1.hour, I18n.t("admin.newsletters.problems.limit"), count: false)
    rescue Postman::NotSetUp => e
      delivery.update!(status: "pending", claimed_at: nil, attempts: 0)
      close("failed", e.message)
    rescue ActiveRecord::ActiveRecordError
      raise
    rescue StandardError => e
      Rails.logger.error "[Newsletter] delivery #{delivery.id}: #{e.class}: #{e.message}"
      fail_with(delivery, I18n.t("admin.newsletters.problems.broken"))
    end

    def skip(delivery)
      delivery.update!(status: "skipped", error: nil)
      nil
    end

    def fail_with(delivery, reason)
      delivery.update!(status: "failed", error: reason.truncate(250))
      nil
    end

    # claimed_at stays: it says since when the key counts.
    def wait(delivery, time, problem = nil, count: true)
      delivery.update!(status: "pending", attempts: count ? delivery.attempts : delivery.attempts - 1)
      row.update_all(retry_at: time.from_now, problem: problem)
      :later
    end

    def release(result)
      row.update_all(problem: nil)
      result
    end

    def finish
      return :done unless row.where(status: "sending").exists?
      # Somebody else's delivery may still be under way; the clock looks again.
      return :later if @campaign.deliveries.open.exists?

      sent = @campaign.deliveries.where(status: "sent").exists?
      failed = @campaign.deliveries.where(status: "failed").count
      problem = I18n.t("admin.newsletters.problems.some_failed", count: failed) if failed.positive?
      close(sent || failed.zero? ? "sent" : "failed", problem)
    end

    def close(status, problem)
      row.where(status: "sending").update_all(status: status, finished_at: Time.current, problem: problem&.truncate(250), updated_at: Time.current)
      :done
    end
  end
end
