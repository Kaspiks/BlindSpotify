# frozen_string_literal: true

class Users::RegistrationsController < Devise::RegistrationsController
  include FollowsInvitations

  layout "unauthenticated"

  rate_limit to: 10, within: 10.minutes, only: :create, with: -> { too_many_tries(new_user_registration_path) }

  before_action(only: :create) { devise_parameter_sanitizer.permit(:sign_up, keys: %i[name gender birth_year country]) }
  before_action :ask_for_invitation, only: %i[new create]

  # The page reads the same for a new address and for one that already has an account. The email tells its owner.
  def create
    build_resource(sign_up_params)
    # The address is often verified on another device, where this session does not exist.
    resource.invitation_key = @invitation&.key
    if wrong_address?
      resource.errors.add(:email, t("accounts.sign_up.other_address"))
      clean_up_passwords(resource)
      render :new, status: :unprocessable_entity
    elsif resource.save(context: :profile)
      request_newsletter
      redirect_to check_email_path, status: :see_other
    elsif taken_only?
      remind(User.find_for_authentication(email: resource.email))
      redirect_to check_email_path, status: :see_other
    else
      resource.errors.delete(:email, :taken)
      clean_up_passwords(resource)
      render :new, status: :unprocessable_entity
    end
  rescue ActiveRecord::RecordNotUnique
    redirect_to check_email_path, status: :see_other
  end

  def check_email; end

  private

  def ask_for_invitation
    @invitation = waiting_invitation
    return if !Setting.invite_only? || @invitation&.usable?

    @state = @invitation&.state
    render :closed, status: :forbidden
  end

  def wrong_address?
    Setting.invite_only? && resource.email.present? && !@invitation.for_address?(resource.email)
  end

  def taken_only?
    resource.errors.count == 1 && resource.errors.of_kind?(:email, :taken)
  end

  def remind(user)
    # They come back with a new invitation, because the first one stopped before they verified their address.
    user.update_column(:invitation_key, @invitation.key) if user && !user.confirmed? && @invitation&.usable?
    return unless user && EmailCooldown.start("sign_up", user.id)

    user.confirmed? ? AccountMailer.already_registered(user).deliver_later : user.send_confirmation_instructions
  end

  # Starts with the account: verifying the address confirms both.
  def request_newsletter
    NewsletterSubscriber.request(resource.email, source: "sign_up") if params[:newsletter] == "1"
  end
end
