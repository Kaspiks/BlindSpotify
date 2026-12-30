# frozen_string_literal: true

class ApplicationController < ActionController::Base
  include Pundit::Authorization
  include PunditExtensions

  # What the styles and scripts need, not Rails' :modern, which also refuses Samsung phones and iPhones from 2023. Opera
  # is left out because its phone versions count differently.
  allow_browser versions: { chrome: 111, safari: 16.4, firefox: 121, ie: false }, block: :refuse_browser

  before_action :authenticate_user!, unless: :devise_controller?

  rescue_from Pundit::NotAuthorizedError, with: :user_not_authorized

  protected

  def render_action_with_errors(action, object:)
    flash_errors_for(object)
    render action, status: :unprocessable_entity
  end

  def sortable_params
    params.permit(:sort, :direction)
  end

  private

  def refuse_browser
    logger.warn "[Browser] Refused: #{request.user_agent.to_s.first(300)}"
    render file: Rails.public_path.join("406-unsupported-browser.html"), layout: false, status: :not_acceptable
  end

  def flash_errors_for(object)
    flash.now[:alert] = error_message_list(object)
  end

  def error_message_list(object, **t_kwargs)
    view_context.message_list(
      object.errors.full_messages,
      default_message: t_context(".failure", **t_kwargs)
    )
  end

  def t_context(key, **kwargs)
    raise "translation key must be relative\nDid you mean?  .#{key}" unless key[0] == '.'

    i18n_scope = self.class.to_s.sub(/Controller\z/, '').underscore.tr('/', '.')

    I18n.t(
      "controllers.#{i18n_scope}.#{action_name}#{key}",
      default: :"controllers.global.#{action_name}#{key}",
      **kwargs
    )
  end

  def too_many_tries(path)
    redirect_to path, alert: t("accounts.too_many_tries"), status: :see_other
  end

  def raise_routing_error(_error)
    raise ActionController::RoutingError, "Not Found"
  end

  def user_not_authorized(exception)
    policy_name = exception.policy.class.to_s.underscore

    flash[:error] = t("#{policy_name}.#{exception.query}", scope: "pundit", default: :default)
    redirect_back_or_to(root_path)
  end
end
