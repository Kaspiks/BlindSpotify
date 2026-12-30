# frozen_string_literal: true

require "rails_helper"

RSpec.describe "News from the mail service", type: :request do
  let(:key) { SecureRandom.bytes(24) }
  let(:subscriber) { NewsletterSubscriber.create!(email: "fan@example.com", confirmed_at: Time.current) }
  let(:campaign) { NewsletterCampaign.create!(name: "News", subject: "Hi", blocks: [{ type: "spacer" }]) }
  let!(:delivery) { campaign.deliveries.create!(subscriber: subscriber, status: "sent", provider_id: "mail-1") }

  around do |example|
    before = ENV["RESEND_WEBHOOK_SECRET"]
    ENV["RESEND_WEBHOOK_SECRET"] = "whsec_#{Base64.strict_encode64(key)}"
    example.run
  ensure
    ENV["RESEND_WEBHOOK_SECRET"] = before
  end

  def report(type, time: Time.current.to_i, secret: key, **data)
    body = { type: type, created_at: Time.current.iso8601, data: { email_id: "mail-1", **data } }.to_json
    signature = OpenSSL::HMAC.base64digest("SHA256", secret, "msg_1.#{time}.#{body}")
    post "/webhooks/resend", params: body, headers: { "Content-Type" => "application/json", "svix-id" => "msg_1", "svix-timestamp" => time.to_s, "svix-signature" => "v1,wrong v1,#{signature}" }
  end

  it "counts arrivals once" do
    report("email.delivered")
    first = delivery.reload.delivered_at
    report("email.delivered")
    expect(response).to have_http_status(:ok)
    expect(first).to be_present
    expect(delivery.reload.delivered_at).to eq(first)
  end

  it "stops writing to inboxes that do not exist and to people who call it spam" do
    report("email.bounced", bounce: { type: "Permanent", message: "No such user" })
    expect(subscriber.reload.stop_reason).to eq("bounced")
    expect(campaign.counts).to include(failed: 1)

    subscriber.confirm!
    report("email.complained")
    expect(subscriber.reload.stop_reason).to eq("complained")
  end

  it "keeps somebody whose inbox is only full" do
    report("email.bounced", bounce: { type: "Temporary", message: "Full" })
    expect(subscriber.reload).to be_active
  end

  it "finds an email whose id was not written down yet" do
    delivery.update!(provider_id: nil)
    report("email.delivered", email_id: "mail-2", tags: { delivery: delivery.id.to_s })
    expect(delivery.reload.delivered_at).to be_present
  end

  it "believes only signed and recent messages" do
    report("email.complained", secret: "somebody else")
    expect(response).to have_http_status(:bad_request)
    report("email.complained", time: 1.hour.ago.to_i)
    expect(response).to have_http_status(:bad_request)
    post "/webhooks/resend", params: "{}"
    expect(response).to have_http_status(:bad_request)
    ENV["RESEND_WEBHOOK_SECRET"] = nil
    report("email.complained")
    expect(response).to have_http_status(:bad_request)
    expect(subscriber.reload).to be_active
  end
end
