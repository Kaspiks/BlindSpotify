# frozen_string_literal: true

class NewsletterMailer < ApplicationMailer
  def confirm(subscriber)
    @confirm_url = newsletter_confirmation_url(token: subscriber.generate_token_for(:confirmation))
    mail(to: subscriber.email, subject: I18n.t("emails.newsletter_confirm.subject"))
  end

  # A campaign to somebody on the list.
  def issue(campaign, subscriber:, delivery:)
    fill(campaign)
    @unsubscribe_url = newsletter_unsubscription_url(token: subscriber.generate_token_for(:unsubscribe))
    # Lets Gmail and Apple Mail show their own unsubscribe button.
    headers["List-Unsubscribe"] = "<#{@unsubscribe_url}>"
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"
    message = mail(to: subscriber.email, from: campaign.sender, subject: @subject, template_name: "issue")
    if campaign.tracking
      part = message.html_part
      part.body = Newsletters::Tracking.add(part.decoded, delivery, self)
    end
    message
  end

  # The same email for whoever writes it: nothing is counted, and its unsubscribe link only shows the newsletter page.
  def test_issue(content, to:)
    fill(content)
    @unsubscribe_url = newsletter_url
    from = content.respond_to?(:sender) ? content.sender : Devise.mailer_sender
    mail(to: to, from: from, subject: I18n.t("admin.newsletters.test_subject", subject: @subject.presence || content.name), template_name: "issue")
  end

  # Only looked at, never sent.
  def preview(content, editing: false)
    fill(content)
    @editing = editing
    @unsubscribe_url = "#"
    mail(to: "you@example.com", subject: @subject, template_name: "issue")
  end

  private

  def fill(content)
    @subject = content.subject
    @preheader = content.preheader
    @blocks = content.blocks
  end
end
