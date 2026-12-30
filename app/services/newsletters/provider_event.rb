# frozen_string_literal: true

module Newsletters
  # What Resend tells us about an email after taking it: delivered, bounced, called spam.
  class ProviderEvent < ApplicationService
    TOLERANCE = 5.minutes

    # Resend signs with Svix: HMAC-SHA256 over "id.timestamp.body", with a base64 secret after "whsec_".
    def self.genuine?(body, id:, timestamp:, signatures:, secret: ENV["RESEND_WEBHOOK_SECRET"])
      return false if [secret, id, timestamp, signatures].any?(&:blank?)
      return false if (Time.current.to_i - timestamp.to_i).abs > TOLERANCE

      expected = OpenSSL::HMAC.base64digest("SHA256", Base64.decode64(secret.delete_prefix("whsec_")), "#{id}.#{timestamp}.#{body}")
      signatures.split.any? do |signature|
        version, value = signature.split(",", 2)
        version == "v1" && ActiveSupport::SecurityUtils.secure_compare(value.to_s, expected)
      end
    end

    def initialize(event)
      @type = event["type"]
      @data = event["data"].is_a?(Hash) ? event["data"] : {}
      @at = Time.zone.parse(event["created_at"].to_s) || Time.current
    end

    def call
      return unless delivery

      case @type
      when "email.delivered" then delivery.happened!(:delivered_at, at: @at)
      when "email.bounced" then bounced
      when "email.complained"
        delivery.happened!(:complained_at, at: @at)
        delivery.subscriber&.unsubscribe!("complained")
      when "email.failed", "email.suppressed"
        delivery.update!(status: "failed", error: reason)
      end
    end

    private

    def delivery
      @delivery ||= NewsletterDelivery.find_by(provider_id: @data["email_id"]) if @data["email_id"].present?
      # The news can arrive before we have written down the id.
      @delivery ||= NewsletterDelivery.find_by(id: @data.dig("tags", "delivery"), provider_id: nil) if @data["tags"].is_a?(Hash)
      @delivery
    end

    def bounced
      delivery.happened!(:bounced_at, at: @at)
      delivery.update!(error: reason)
      delivery.subscriber&.unsubscribe!("bounced") if @data.dig("bounce", "type") == "Permanent"
    end

    def reason
      (@data.dig("bounce", "message") || @data.dig("failed", "reason") || @type).to_s.truncate(250)
    end
  end
end
