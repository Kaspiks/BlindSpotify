# frozen_string_literal: true

module Admin
  class NewsletterSubscribersController < BaseController
    before_action :set_subscriber, except: :index

    def index
      @presenter = Admin::NewsletterSubscribers::IndexPresenter.new(state: params[:state], query: params[:q], page: params[:page])
    end

    def unsubscribe
      @subscriber.unsubscribe!("removed")
      redirect_to admin_newsletter_subscribers_path, notice: t_context(".success", email: @subscriber.email), status: :see_other
    end

    # Forgets the address. The numbers of sent newsletters stay.
    def destroy
      @subscriber.destroy!
      redirect_to admin_newsletter_subscribers_path, notice: t_context(".success"), status: :see_other
    end

    private

    def set_subscriber
      @subscriber = NewsletterSubscriber.find(params[:id])
    end
  end
end
