class ApplicationMailer < ActionMailer::Base
  helper EmailHelper
  default from: -> { Devise.mailer_sender }
  layout "mailer"
end
