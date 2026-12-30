# frozen_string_literal: true

module Admin
  class EmailImagesController < BaseController
    rate_limit to: 60, within: 10.minutes, by: -> { current_user.id }, with: -> { render json: { error: t("accounts.too_many_tries") }, status: :too_many_requests }

    def create
      image = NewsletterImage.add(params[:file])
      if image.persisted?
        render json: { path: image.path }, status: :created
      else
        render json: { error: image.errors.map { |error| t("admin.email_editor.show.picture_errors.#{error.type}") }.first }, status: :unprocessable_entity
      end
    end
  end
end
