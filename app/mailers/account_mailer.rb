# frozen_string_literal: true

# Everything about an account: verifying the address, a new password, and warnings.
class AccountMailer < Devise::Mailer
  default template_path: "account_mailer"

  # Somebody signed up with an address that already has an account. The page says nothing about it; this does.
  def already_registered(user)
    @resource = user
    mail(to: user.email, subject: I18n.t("emails.already_registered.subject"))
  end

  protected

  def headers_for(action, opts)
    super.merge(subject: I18n.t("emails.#{action}.subject"))
  end
end
