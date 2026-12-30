# frozen_string_literal: true

# Asking for the newsletter. The answer is the same for everybody; the email decides.
class NewslettersController < ApplicationController
  layout "unauthenticated"

  skip_before_action :authenticate_user!
  rate_limit to: 5, within: 10.minutes, only: :create, with: -> { too_many_tries(newsletter_path) }

  def show; end

  def create
    # People never see this field, programs that fill in forms do.
    return render :check_email if params[:website].present?

    @email = params[:email].to_s
    subscriber = NewsletterSubscriber.request(@email, source: params[:source] == "home" ? "home" : "page")
    if subscriber.errors.any?
      @error = t("accounts.newsletter.invalid_email")
      render :show, status: :unprocessable_entity
    else
      subscriber.send_confirmation
      render :check_email
    end
  end
end
