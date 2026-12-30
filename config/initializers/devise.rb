Devise.setup do |config|
  require "devise/orm/active_record"
  config.mailer = "AccountMailer"
  config.parent_mailer = "ApplicationMailer"
  config.mailer_sender = ENV.fetch("MAIL_FROM", "BlindJam <noreply@blindjam.com>")
  config.stretches = Rails.env.test? ? 1 : 12
  # The same answer whether or not an address has an account.
  config.paranoid = true

  config.password_length = 10..128
  config.reset_password_within = 1.hour
  config.send_password_change_notification = true

  # Nobody signs in with an address they have not shown to be theirs.
  config.allow_unconfirmed_access_for = 0.days
  config.confirm_within = 1.day
  config.reconfirmable = true

  # Slows guessing at one account down; the rate limits in the controllers do the same for one visitor.
  config.lock_strategy = :failed_attempts
  config.unlock_strategy = :time
  config.maximum_attempts = 10
  config.unlock_in = 15.minutes
  config.last_attempt_warning = false

  config.remember_for = 2.weeks
  config.expire_all_remember_me_on_sign_out = true
  config.default_scope = :user
  config.sign_out_all_scopes = true
  config.navigational_formats = ["*/*", :html, :turbo_stream]
  config.sign_out_via = :delete
end
