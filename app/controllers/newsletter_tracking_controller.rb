# frozen_string_literal: true

# Counts that a newsletter was opened or a link in it was followed. No cookies, no addresses, once per person.
class NewsletterTrackingController < ActionController::Base # rubocop:disable Rails/ApplicationController
  PIXEL = Base64.decode64("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7").freeze

  before_action { response.headers["Cache-Control"] = "no-store" }

  def open
    delivery = NewsletterDelivery.find_by(id: Newsletters::Tracking.open(params[:token]))
    delivery&.happened!(:opened_at)
    send_data PIXEL, type: "image/gif", disposition: "inline"
  end

  # Only goes to addresses that we signed ourselves, so nobody can use it to send people elsewhere.
  def click
    id, url = Newsletters::Tracking.click(params[:token])
    return redirect_to("/", allow_other_host: false) unless url

    if (delivery = NewsletterDelivery.find_by(id: id))
      delivery.happened!(:clicked_at)
      delivery.happened!(:opened_at)
    end
    redirect_to url, allow_other_host: true
  end
end
