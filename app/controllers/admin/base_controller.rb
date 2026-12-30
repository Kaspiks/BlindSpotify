# frozen_string_literal: true

module Admin
  class BaseController < ApplicationController
    # ApplicationController asks for a login first. This runs for every admin page.
    before_action :authorize_admin!

    layout "admin"

    helper_method :admin_navigation_presenter

    private

    def authorize_admin!
      return if current_user&.admin?

      respond_to do |format|
        # Not "back": the page they came from can be another admin page, which would redirect forever.
        format.html { redirect_to root_path, alert: t("pundit.admin_area") }
        format.any { head :forbidden }
      end
    end

    def admin_navigation_presenter
      @admin_navigation_presenter ||= Admin::NavigationPresenter.new(
        view_context: view_context,
        controller_path: controller_path,
        user: current_user
      )
    end
  end
end
