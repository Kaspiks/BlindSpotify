# frozen_string_literal: true

# Pictures in newsletters, for anybody who has the email. The address never changes, so it may be kept for a year.
class NewsletterImagesController < ActionController::Base # rubocop:disable Rails/ApplicationController
  def show
    image = NewsletterImage.find_by(token: params[:token].to_s, extension: params[:extension].to_s)
    return head :not_found unless image&.file&.attached?

    expires_in 1.year, public: true
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = "default-src 'none'"
    send_data image.file.download, type: image.content_type, disposition: "inline"
  end
end
