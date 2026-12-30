# frozen_string_literal: true

class Users::PasswordsController < Devise::PasswordsController
  include FollowsInvitations

  layout "unauthenticated"

  rate_limit to: 5, within: 10.minutes, only: :create, with: -> { too_many_tries(new_user_password_path) }
  rate_limit to: 10, within: 10.minutes, only: :update, with: -> { too_many_tries(new_user_password_path) }, name: "update"

  # The link was sent to their address, so whoever used it has shown that it is theirs.
  def update
    super { |user| Accounts::Verify.call(user) if user.errors.empty? && !user.confirmed? }
  end

  protected

  def after_resetting_password_path_for(user)
    user_signed_in? ? path_after_signing_in(user) : new_user_session_path
  end
end
