# frozen_string_literal: true

require "net/http"

module Newsletters
  # Hands one email to Resend. Without an API key, outside production, the email goes the way other emails go there.
  class Postman < ApplicationService
    # This email will never go out. / Try again later. / Nothing goes out until somebody changes the settings.
    class Refused < StandardError; end
    class Busy < StandardError; end
    class LimitReached < StandardError; end
    class NotSetUp < StandardError; end

    ENDPOINT = URI("https://api.resend.com/emails")

    def self.ready?
      ENV["RESEND_API_KEY"].present? || !Rails.env.production?
    end

    def initialize(message, key:, delivery_id: nil)
      @message = message
      @key = key
      @delivery_id = delivery_id
    end

    # The id of the email at Resend, if there is one.
    def call
      raise NotSetUp, I18n.t("admin.newsletters.problems.no_key") unless self.class.ready?
      return @message.deliver_now && nil if ENV["RESEND_API_KEY"].blank?

      read(post)
    rescue Net::OpenTimeout, Net::ReadTimeout, SocketError, SystemCallError, EOFError, OpenSSL::SSL::SSLError => e
      raise Busy, e.class.name
    end

    private

    def post
      request = Net::HTTP::Post.new(ENDPOINT, "Authorization" => "Bearer #{ENV.fetch("RESEND_API_KEY")}", "Content-Type" => "application/json",
                                              "User-Agent" => "BlindJam/1.0", "Idempotency-Key" => @key)
      request.body = payload.to_json
      Net::HTTP.start(ENDPOINT.host, ENDPOINT.port, use_ssl: true, open_timeout: 10, read_timeout: 20) { |http| http.request(request) }
    end

    def payload
      mail = @message.message
      body = {
        from: mail[:from].unparsed_value, to: mail.to, subject: mail.subject,
        html: mail.html_part.decoded, text: mail.text_part.decoded,
        headers: %w[List-Unsubscribe List-Unsubscribe-Post].index_with { |name| mail[name]&.value }.compact
      }
      body[:tags] = [{ name: "delivery", value: @delivery_id.to_s }] if @delivery_id
      body
    end

    def read(response)
      answer = JSON.parse(response.body.presence || "{}") rescue {} # rubocop:disable Style/RescueModifier
      reason = answer["message"].to_s.truncate(200)
      case response.code.to_i
      when 200..299 then answer["id"]
      when 401, 403 then raise NotSetUp, reason
      when 409
        # The same key with other words in it: the first try did arrive.
        raise Busy, reason unless answer["name"] == "invalid_idempotent_request"
      when 429
        raise answer["name"].to_s.include?("quota") ? LimitReached : Busy, reason
      when 500..599 then raise Busy, reason
      else
        raise reason.match?(/api key/i) ? NotSetUp : Refused, reason
      end
    end
  end
end
