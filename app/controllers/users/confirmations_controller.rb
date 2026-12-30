# frozen_string_literal: true

# The link in the email opens a page that asks for the password, and only then is the address verified. Otherwise
# somebody could sign up with your address and their password, and your click would open that account for them. It
# also keeps mail scanners, which open every link, from verifying anything.
class Users::ConfirmationsController < Devise::ConfirmationsController
  include FollowsInvitations

  layout "unauthenticated"

  rate_limit to: 5, within: 10.minutes, only: :create, with: -> { too_many_tries(new_user_confirmation_path) }
  rate_limit to: 10, within: 3.minutes, only: :finish, with: -> { too_many_tries(new_user_session_path) }, name: "finish"

  before_action :find_by_link, only: [:show, :finish]

  def show
    @token = params[:confirmation_token].to_s
  end

  def finish
    if resource.valid_for_authentication? { resource.valid_password?(params[:password].to_s) }
      result = Accounts::Verify.call(resource)
      return refuse(result) unless result.verified?

      sign_in(resource_name, resource)
      path = path_after_signing_in(resource, verified: result)
      flash[:notice] ||= t("accounts.confirmation.done") unless flash[:alert]
      redirect_to path, status: :see_other
    else
      @token = params[:confirmation_token].to_s
      @error = t("accounts.confirmation.wrong_password")
      render :show, status: :unprocessable_entity
    end
  end

  private

  def refuse(result)
    return redirect_to new_user_session_path, alert: t("accounts.confirmation.failed"), status: :see_other unless result.state

    @state = result.state
    render "devise/registrations/closed", status: :forbidden
  end

  def find_by_link
    token = params[:confirmation_token].presence
    self.resource = token && User.find_by(confirmation_token: token.to_s)
    usable = resource && resource.confirmation_sent_at&.after?(Devise.confirm_within.ago) &&
             (resource.pending_reconfirmation? || !resource.confirmed?)
    return if usable

    already = resource&.confirmed? && !resource.pending_reconfirmation?
    self.resource = User.new
    already ? resource.errors.add(:email, :already_confirmed) : resource.errors.add(:confirmation_token, :invalid)
    render :new, status: :unprocessable_entity
  end
end
