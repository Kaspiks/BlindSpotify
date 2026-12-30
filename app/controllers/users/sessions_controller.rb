# frozen_string_literal: true

class Users::SessionsController < Devise::SessionsController
  include FollowsInvitations

  layout "unauthenticated"

  rate_limit to: 10, within: 3.minutes, only: :create, with: -> { too_many_tries(new_user_session_path) }

  def destroy
    signed_out = (Devise.sign_out_all_scopes ? sign_out : sign_out(resource_name))
    set_flash_message! :notice, :signed_out if signed_out
    redirect_to after_sign_out_path_for(resource_name), status: :see_other
  end

  protected

  def after_sign_in_path_for(resource)
    @after_signing_in ||= back_to_demo(resource) || path_after_signing_in(resource)
  end

  private

  # Testers come from a link in an email. Other pages are left out on purpose: sounds and pictures ask for a sign-in too.
  def back_to_demo(resource)
    wanted = stored_location_for(resource)
    wanted if wanted.to_s.match?(%r{\A/demo(/\d+)?\z}) && waiting_invitation.nil?
  end
end
