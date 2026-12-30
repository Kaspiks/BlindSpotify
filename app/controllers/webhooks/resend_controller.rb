# frozen_string_literal: true

module Webhooks
  # Resend reports here what became of an email. Only signed messages count.
  class ResendController < ActionController::Base # rubocop:disable Rails/ApplicationController
    skip_forgery_protection

    def create
      body = request.raw_post
      genuine = Newsletters::ProviderEvent.genuine?(body, id: request.headers["svix-id"], timestamp: request.headers["svix-timestamp"],
                                                          signatures: request.headers["svix-signature"])
      return head :bad_request unless genuine

      Newsletters::ProviderEvent.call(JSON.parse(body))
      head :ok
    rescue JSON::ParserError
      head :bad_request
    end
  end
end
