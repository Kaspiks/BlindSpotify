# frozen_string_literal: true

class NewsletterUnsubscriptionsController < ApplicationController
  layout "unauthenticated"

  skip_before_action :authenticate_user!
  # Mail programs post here themselves (List-Unsubscribe-Post). The signed token is what allows it.
  skip_forgery_protection only: :create

  def show
    @token = params[:token].to_s
    NewsletterSubscriber.find_by_token_for(:unsubscribe, @token) ? render("newsletters/unsubscribe") : finish("invalid")
  end

  def create
    subscriber = NewsletterSubscriber.find_by_token_for(:unsubscribe, params[:token].to_s)
    subscriber&.unsubscribe!
    finish(subscriber ? "unsubscribed" : "invalid")
  end

  private

  def finish(state)
    @state = state
    render "newsletters/done", status: state == "invalid" ? :unprocessable_entity : :ok
  end
end
