# frozen_string_literal: true

require "rails_helper"

RSpec.describe "The newsletter list" do
  include ActiveJob::TestHelper

  let(:mails) { ActionMailer::Base.deliveries }

  before { mails.clear }

  def subscribe(email, **more)
    perform_enqueued_jobs { post newsletter_path, params: { email: email, **more } }
  end

  it "adds somebody after they confirm from their inbox" do
    subscribe("Fan@Example.com", source: "home")
    subscriber = NewsletterSubscriber.find_by!(email: "fan@example.com")
    expect(subscriber).not_to be_active
    token = CGI.unescape(mails.last.text_part.decoded[/newsletter\/confirm\?token=(\S+)/, 1])

    get newsletter_confirmation_path(token: token)
    expect(subscriber.reload).not_to be_active
    post newsletter_confirmation_path, params: { token: token }
    expect(subscriber.reload).to be_active
    post newsletter_confirmation_path, params: { token: token }
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "does not flood an inbox and does not tell who is on the list" do
    2.times { subscribe("fan@example.com") }
    expect(mails.size).to eq(1)
    first = response.location
    NewsletterSubscriber.first.confirm!
    subscribe("fan@example.com")
    expect(mails.size).to eq(1)
    expect(response.location).to eq(first)
  end

  it "ignores robots and nonsense" do
    subscribe("robot@example.com", website: "http://spam.example")
    subscribe("not an address")
    expect(NewsletterSubscriber.count).to eq(0)
  end

  it "unsubscribes with one press, also from the button of the email program" do
    subscriber = NewsletterSubscriber.create!(email: "fan@example.com", confirmed_at: Time.current)
    token = subscriber.generate_token_for(:unsubscribe)
    get newsletter_unsubscription_path(token: token)
    expect(subscriber.reload).to be_active
    post newsletter_unsubscription_path(token: token), params: { "List-Unsubscribe" => "One-Click" }
    expect(subscriber.reload).not_to be_active
    post newsletter_unsubscription_path(token: "#{token}x")
    expect(response).to have_http_status(:unprocessable_content)
  end
end
