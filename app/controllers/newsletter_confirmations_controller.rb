# frozen_string_literal: true

class NewsletterConfirmationsController < ApplicationController
  layout "unauthenticated"

  skip_before_action :authenticate_user!

  # Mail programs open links by themselves to check them, so opening one only shows a button.
  def show
    @token = params[:token].to_s
    finish("invalid") unless NewsletterSubscriber.find_by_token_for(:confirmation, @token)
    render "newsletters/confirm" unless performed?
  end

  def create
    subscriber = NewsletterSubscriber.find_by_token_for(:confirmation, params[:token].to_s)
    subscriber&.confirm!
    finish(subscriber ? "confirmed" : "invalid")
  end

  private

  def finish(state)
    @state = state
    render "newsletters/done", status: state == "invalid" ? :unprocessable_entity : :ok
  end
end
