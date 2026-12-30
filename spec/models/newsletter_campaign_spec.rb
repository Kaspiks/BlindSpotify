# frozen_string_literal: true

require "rails_helper"

RSpec.describe NewsletterCampaign do
  include ActiveJob::TestHelper
  include ActiveSupport::Testing::TimeHelpers

  let(:content) { { name: "News", subject: "Hello", blocks: [{ type: "text", html: '<p>Hi <a href="https://blindjam.com/rooms">there</a></p>' }] } }
  let(:campaign) { described_class.create!(content) }
  let(:mails) { ActionMailer::Base.deliveries }

  before { mails.clear }

  def subscribers(count)
    Array.new(count) { |i| NewsletterSubscriber.create!(email: "fan#{i}@example.com", confirmed_at: Time.current) }
  end

  def tick
    perform_enqueued_jobs { NewsletterClockJob.perform_now }
  end

  describe "sending" do
    it "writes once to everybody who confirmed and has not left" do
      fans = subscribers(3)
      NewsletterSubscriber.create!(email: "waiting@example.com")
      fans.last.unsubscribe!
      perform_enqueued_jobs { campaign.send_now! }

      expect(mails.flat_map(&:to)).to contain_exactly("fan0@example.com", "fan1@example.com")
      expect(campaign.reload).to be_sent
      expect(mails.first["List-Unsubscribe-Post"].value).to eq("List-Unsubscribe=One-Click")
      expect(mails.first.html_part.decoded).to include("/newsletter/unsubscribe?token=")
      expect(mails.first.text_part.decoded).to include("/newsletter/unsubscribe?token=")

      3.times { tick }
      Newsletters::SendRun.call(campaign)
      expect(mails.size).to eq(2)
      expect { campaign.send_now! }.to raise_error(described_class::NotPossible)
    end

    it "leaves out somebody who unsubscribes while it is being sent" do
      fans = subscribers(2)
      campaign.send_now!
      fans.first.unsubscribe!
      Newsletters::SendRun.call(campaign)
      expect(mails.flat_map(&:to)).to eq(["fan1@example.com"])
      expect(campaign.counts).to include(sent: 1, skipped: 1)
    end

    it "goes on where a stopped server left off, with the same key" do
      subscribers(2)
      campaign.send_now!
      lost = campaign.deliveries.order(:id).first
      lost.update!(status: "sending", claimed_at: 10.minutes.ago, attempts: 1)
      campaign.update_columns(lease_until: 1.minute.ago)
      keys = []
      allow(Newsletters::Postman).to receive(:call) { |_, key:, **| keys << key; "id-#{key}" }
      tick
      expect(keys).to contain_exactly(lost.idempotency_key, campaign.deliveries.order(:id).last.idempotency_key)
      expect(campaign.reload).to be_sent
    end

    it "lets only one worker send at a time" do
      subscribers(1)
      campaign.send_now!
      campaign.update_columns(lease_until: 1.minute.from_now)
      expect(Newsletters::SendRun.call(campaign)).to eq(:done)
      expect(mails).to be_empty
    end

    it "waits when the mail service is busy or its limit is reached, and counts refusals" do
      subscribers(2)
      campaign.send_now!
      answers = [-> { raise Newsletters::Postman::Refused, "No such address" }, -> { raise Newsletters::Postman::LimitReached, "quota" }]
      allow(Newsletters::Postman).to receive(:call) { (answers.shift || -> { "id" }).call }
      expect(Newsletters::SendRun.call(campaign)).to eq(:later)
      expect(campaign.reload).to be_sending
      expect(campaign.retry_at).to be > 50.minutes.from_now
      expect(described_class.waiting_for_worker).to be_empty

      travel(61.minutes) { tick }
      expect(campaign.reload).to be_sent
      expect(campaign.counts).to include(sent: 1, failed: 1)
      expect(campaign.problem).to eq("One email could not be sent.")
    end

    it "stops when the key is wrong, and can go on afterwards" do
      subscribers(2)
      campaign.send_now!
      allow(Newsletters::Postman).to receive(:call).and_raise(Newsletters::Postman::NotSetUp, "API key is invalid")
      Newsletters::SendRun.call(campaign)
      expect(campaign.reload).to be_failed
      expect(campaign.problem).to eq("API key is invalid")

      allow(Newsletters::Postman).to receive(:call).and_call_original
      perform_enqueued_jobs { campaign.resume! }
      expect(campaign.reload).to be_sent
      expect(mails.size).to eq(2)
    end

    it "can be stopped half way" do
      subscribers(2)
      campaign.send_now!
      allow(Newsletters::Postman).to receive(:call) { described_class.find(campaign.id).stop!; "id" }
      Newsletters::SendRun.call(campaign)
      expect(campaign.reload).to be_failed
      expect(campaign.counts).to include(sent: 1, waiting: 1)
    end

    it "is not possible without readers, a subject or blocks" do
      expect { campaign.send_now! }.to raise_error(described_class::NotPossible, "nobody")
      subscribers(1)
      campaign.update!(subject: "")
      expect { campaign.send_now! }.to raise_error(ActiveRecord::RecordInvalid)
      expect(campaign.reload).to be_draft
    end
  end

  describe "scheduling" do
    before { subscribers(1) }

    it "goes out at the time on the wall, in summer and in winter" do
      travel_to Time.utc(2027, 3, 20, 12)
      campaign.schedule!(at: "2027-03-27T18:00", time_zone: "Europe/Riga", repeats: "daily")
      expect(campaign.scheduled_at).to eq(Time.utc(2027, 3, 27, 16))
      tick
      expect(mails).to be_empty

      travel_to Time.utc(2027, 3, 27, 16, 1)
      tick
      expect(mails.size).to eq(1)
      expect(described_class.find_by!(status: "scheduled").scheduled_at).to eq(Time.utc(2027, 3, 28, 15))
      tick
      expect([mails.size, described_class.count]).to eq([1, 2])
    end

    it "keeps the 31st, and sends once after a long pause" do
      travel_to Time.utc(2027, 1, 30)
      campaign.schedule!(at: "2027-01-31T10:00", time_zone: "UTC", repeats: "monthly")
      travel_to Time.utc(2027, 1, 31, 10, 1)
      tick
      expect(described_class.find_by!(status: "scheduled").scheduled_at).to eq(Time.utc(2027, 2, 28, 10))
      travel_to Time.utc(2027, 5, 15)
      tick
      expect(mails.size).to eq(2)
      expect(described_class.find_by!(status: "scheduled").scheduled_at).to eq(Time.utc(2027, 5, 31, 10))
    end

    it "can be moved and cancelled, and refuses times that make no sense" do
      campaign.schedule!(at: 2.days.from_now.strftime("%FT%H:%M"), time_zone: "UTC")
      campaign.schedule!(at: 3.days.from_now.strftime("%FT%H:%M"), time_zone: "UTC", repeats: "weekly")
      campaign.cancel!
      expect([campaign.status, campaign.scheduled_at, campaign.repeats]).to eq(["draft", nil, "never"])
      travel(4.days) { tick }
      expect(mails).to be_empty
      expect { campaign.schedule!(at: "2020-01-01T10:00", time_zone: "UTC") }.to raise_error(described_class::NotPossible, "past_time")
      expect { campaign.schedule!(at: "soon", time_zone: "UTC") }.to raise_error(described_class::NotPossible, "bad_time")
      expect { campaign.schedule!(at: 1.day.from_now.strftime("%FT%H:%M"), time_zone: "Mars/Base") }.to raise_error(ActiveRecord::RecordInvalid)
    end

    it "fails in words when everybody has left by then" do
      campaign.schedule!(at: 1.day.from_now.strftime("%FT%H:%M"), time_zone: "UTC")
      NewsletterSubscriber.destroy_all
      travel(25.hours) { tick }
      expect(campaign.reload).to be_failed
      expect(campaign.problem).to eq("Nobody is subscribed, so nothing was sent.")
    end
  end

  it "only sends from our own domain" do
    campaign.sender_email = "boss@bank.example"
    expect(campaign).not_to be_valid
    campaign.assign_attributes(sender_email: "hello@#{described_class.sender_domain}", sender_name: "Bad\r\nBcc: x@y.z")
    expect(campaign).to be_valid
    expect(campaign.sender).not_to match(/[\r\n]/)
  end
end

# == Schema Information
#
# Table name: newsletter_campaigns
#
#  id                            :bigint           not null, primary key
#  audience(everybody or groups) :string           default("everybody"), not null
#  blocks                        :jsonb            not null
#  finished_at                   :datetime
#  lease_until                   :datetime
#  lock_version                  :integer          default(0), not null
#  name                          :string           not null
#  preheader                     :string           default(""), not null
#  problem                       :string
#  repeats                       :string           default("never"), not null
#  repeats_since                 :datetime
#  retry_at                      :datetime
#  scheduled_at                  :datetime
#  sender_email                  :string           not null
#  sender_name                   :string           not null
#  started_at                    :datetime
#  status                        :string           default("draft"), not null
#  subject                       :string           default(""), not null
#  time_zone                     :string           default("UTC"), not null
#  tracking                      :boolean          default(TRUE), not null
#  created_at                    :datetime         not null
#  updated_at                    :datetime         not null
#  first_campaign_id             :bigint
#
# Indexes
#
#  index_newsletter_campaigns_on_first_campaign_id  (first_campaign_id)
#  index_newsletter_campaigns_on_status             (status)
#  index_newsletter_campaigns_once_per_repeat       (first_campaign_id,scheduled_at) UNIQUE
#
# Foreign Keys
#
#  fk_rails_...  (first_campaign_id => newsletter_campaigns.id) ON DELETE => nullify
#
