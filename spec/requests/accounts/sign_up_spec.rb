# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Signing up and in" do
  include ActiveJob::TestHelper

  let(:password) { "a-long-enough-one" }
  let(:mails) { ActionMailer::Base.deliveries }

  before do
    Setting.set("invite_only", false)
    host! "example.com"
    mails.clear
  end

  def sign_up(email: "new@example.com", **more)
    perform_enqueued_jobs do
      post user_registration_path, params: { user: { email: email, password: password, password_confirmation: password, name: "New", gender: "undisclosed" }, **more }
    end
  end

  def link_in(mail, path)
    mail.text_part.decoded[%r{http://\S+#{path}\S+}] || raise("no link in #{mail.text_part.decoded}")
  end

  def token_in(mail, path, name)
    Rack::Utils.parse_query(URI(link_in(mail, path)).query)[name]
  end

  it "lets nobody in before the address is verified" do
    sign_up
    expect(response).to redirect_to(check_email_path)
    expect(mails.map(&:to)).to eq([["new@example.com"]])
    expect(User.find_by(email: "new@example.com")).not_to be_confirmed

    post user_session_path, params: { user: { email: "new@example.com", password: password } }
    get games_path
    expect(response).to redirect_to(new_user_session_path)
  end

  it "verifies with the link and the password, not with the link alone" do
    sign_up
    token = token_in(mails.last, "/users/confirmation", "confirmation_token")
    user = User.find_by(email: "new@example.com")

    get user_confirmation_path(confirmation_token: token)
    expect(response).to have_http_status(:ok)
    expect(user.reload).not_to be_confirmed

    post finish_user_confirmation_path, params: { confirmation_token: token, password: "not the password" }
    expect(response).to have_http_status(:unprocessable_content)
    expect(user.reload).not_to be_confirmed

    post finish_user_confirmation_path, params: { confirmation_token: token, password: password }
    expect(response).to redirect_to(root_path)
    expect(user.reload).to be_confirmed
    get games_path
    expect(response).to have_http_status(:ok)
  end

  it "refuses an old or made-up link" do
    sign_up
    token = token_in(mails.last, "/users/confirmation", "confirmation_token")
    User.update_all(confirmation_sent_at: 25.hours.ago)
    get user_confirmation_path(confirmation_token: token)
    expect(response).to have_http_status(:unprocessable_content)
    get user_confirmation_path(confirmation_token: "nonsense")
    expect(response).to have_http_status(:unprocessable_content)
    get user_confirmation_path
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "says the same for an address that already has an account, and only writes to its owner" do
    create(:user, email: "old@example.com")
    sign_up(email: "Old@example.com")
    expect(response).to redirect_to(check_email_path)
    expect(User.count).to eq(1)
    expect(mails.last.to).to eq(["old@example.com"])
    expect(mails.last.subject).to eq(I18n.t("emails.already_registered.subject"))
  end

  it "asks for a password of ten characters" do
    post user_registration_path, params: { user: { email: "new@example.com", password: "short", password_confirmation: "short" } }
    expect(response).to have_http_status(:unprocessable_content)
    expect(User.count).to eq(0)
  end

  it "cannot be used to become an administrator" do
    post user_registration_path, params: { user: { email: "new@example.com", password: password, password_confirmation: password, name: "New", gender: "undisclosed", admin: true, confirmed_at: Time.current } }
    user = User.find_by(email: "new@example.com")
    expect(user).not_to be_admin
    expect(user).not_to be_confirmed
  end

  it "puts somebody on the newsletter only when they ticked it and verified their address" do
    sign_up(newsletter: "1")
    expect(NewsletterSubscriber.active).to be_empty
    token = token_in(mails.last, "/users/confirmation", "confirmation_token")
    post finish_user_confirmation_path, params: { confirmation_token: token, password: password }
    expect(NewsletterSubscriber.active.pluck(:email)).to eq(["new@example.com"])

    sign_up(email: "other@example.com")
    expect(NewsletterSubscriber.where(email: "other@example.com")).to be_empty
  end

  it "locks an account after ten wrong passwords and gives nothing away" do
    user = create(:user, password: password)
    10.times { post user_session_path, params: { user: { email: user.email, password: "wrong" } } }
    expect(user.reload).to be_access_locked
    locked = response.body

    post user_session_path, params: { user: { email: user.email, password: password } }
    get games_path
    expect(response).to redirect_to(new_user_session_path)
    post user_session_path, params: { user: { email: "nobody@example.com", password: "wrong" } }
    expect(response.body.scan(/role="alert"[^>]*>[^<]+/)).to eq(locked.scan(/role="alert"[^>]*>[^<]+/))
  end

  it "changes a forgotten password once, tells the owner and signs other devices out" do
    user = create(:user, password: password)
    other_device = open_session
    other_device.host! "example.com"
    other_device.post user_session_path, params: { user: { email: user.email, password: password } }
    other_device.get games_path
    expect(other_device.response).to have_http_status(:ok)

    perform_enqueued_jobs { post user_password_path, params: { user: { email: user.email } } }
    known = response.location
    token = token_in(mails.last, "/users/password/edit", "reset_password_token")
    fresh = "another-long-one"
    perform_enqueued_jobs { put user_password_path, params: { user: { reset_password_token: token, password: fresh, password_confirmation: fresh } } }
    expect(user.reload.valid_password?(fresh)).to be(true)
    expect(mails.last.subject).to eq(I18n.t("emails.password_change.subject"))

    other_device.get games_path
    expect(other_device.response.location).to eq(new_user_session_url)

    put user_password_path, params: { user: { reset_password_token: token, password: password, password_confirmation: password } }
    expect(user.reload.valid_password?(fresh)).to be(true)

    delete destroy_user_session_path
    post user_password_path, params: { user: { email: "nobody@example.com" } }
    expect(response.location).to eq(known)
  end

  it "keeps links out of the log" do
    expect(ActionMailer::MailDeliveryJob.log_arguments).to be(false)
  end

  it "does not take files from strangers" do
    post "/rails/active_storage/direct_uploads", params: { blob: { filename: "a.png", byte_size: 1, checksum: "x", content_type: "image/png" } }
    expect(response).to have_http_status(:not_found)
  end
end
