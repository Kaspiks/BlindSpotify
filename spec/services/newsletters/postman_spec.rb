# frozen_string_literal: true

require "rails_helper"

RSpec.describe Newsletters::Postman do
  let(:campaign) { NewsletterCampaign.new(name: "News", subject: "Hi", blocks: [{ type: "text", html: "<p>Hello</p>" }]) }
  let(:message) { NewsletterMailer.test_issue(campaign, to: "me@example.com") }
  let(:http) { instance_double(Net::HTTP) }

  around do |example|
    ENV["RESEND_API_KEY"] = "test-key"
    example.run
  ensure
    ENV.delete("RESEND_API_KEY")
  end

  before { allow(Net::HTTP).to receive(:start).and_yield(http) }

  def answer(code, body)
    allow(http).to receive(:request) do |request|
      @request = request
      instance_double(Net::HTTPResponse, code: code.to_s, body: body.to_json)
    end
  end

  it "hands over both versions with a key that stops doubles" do
    answer(200, id: "mail-1")
    expect(described_class.call(message, key: "newsletter/1", delivery_id: 1)).to eq("mail-1")
    sent = JSON.parse(@request.body)
    expect(@request["Idempotency-Key"]).to eq("newsletter/1")
    expect(sent).to include("to" => ["me@example.com"], "tags" => [{ "name" => "delivery", "value" => "1" }])
    expect(sent["from"]).to include(campaign.sender_email)
    expect(sent["html"]).to include("Hello")
    expect(sent["text"]).to include("Hello")
  end

  {
    [422, { name: "validation_error", message: "Bad address" }] => described_class::Refused,
    [403, { message: "Domain is not verified" }] => described_class::NotSetUp,
    [400, { message: "API key is invalid" }] => described_class::NotSetUp,
    [429, { name: "rate_limit_exceeded" }] => described_class::Busy,
    [429, { name: "daily_quota_exceeded" }] => described_class::LimitReached,
    [500, {}] => described_class::Busy
  }.each do |(code, body), error|
    it "calls #{code} #{body.values.first} #{error.name.demodulize}" do
      answer(code, body)
      expect { described_class.call(message, key: "k") }.to raise_error(error)
    end
  end

  it "tries again later when nobody answers" do
    allow(http).to receive(:request).and_raise(Net::ReadTimeout)
    expect { described_class.call(message, key: "k") }.to raise_error(described_class::Busy)
  end
end
