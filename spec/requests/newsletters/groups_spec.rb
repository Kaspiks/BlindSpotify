# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Newsletters for chosen groups", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:group) { create(:group, name: "Testers") }
  let(:content) { Newsletters::StarterBlocks::ALL["spotify_preview"].slice(:name, :subject, :preheader, :blocks) }
  let(:newsletter) { NewsletterCampaign.create!(**content) }

  before do
    Access::Setup.call
    sign_in create(:user, :admin)
  end

  def subscribe(email, **attributes)
    NewsletterSubscriber.create!(email: email, confirmed_at: Time.current, **attributes)
  end

  def member(**attributes)
    create(:user, **attributes).tap { |user| group.group_memberships.create!(user: user) }
  end

  it "reaches only members who subscribed themselves" do
    wanted = subscribe(member.email)
    subscribe("stranger@example.com")
    member
    subscribe(member.email, unsubscribed_at: Time.current)
    subscribe(member(suspended_at: Time.current).email)
    patch audience_admin_newsletter_path(newsletter), params: { audience: "groups", group_ids: [group.id] }

    get admin_newsletter_path(newsletter)
    expect(response.body).to include("One person in these groups is subscribed.", "2 other members won&#39;t get it")
    post send_now_admin_newsletter_path(newsletter)
    expect(newsletter.reload.deliveries.map(&:subscriber)).to eq([wanted])
  end

  it "sends to everybody unless told otherwise" do
    subscribe("a@example.com")
    subscribe(member.email)
    newsletter.send_now!
    expect(newsletter.deliveries.count).to eq(2)
  end

  it "never falls back to everybody when the group is gone" do
    subscribe("a@example.com")
    subscribe(member.email)
    newsletter.choose_audience!("groups", [group.id])
    newsletter.schedule!(at: 1.day.from_now.strftime("%Y-%m-%dT%H:%M"), time_zone: "UTC")
    group.destroy!
    travel_to(2.days.from_now) { NewsletterCampaign.find(newsletter.id).start! }

    expect(newsletter.reload).to have_attributes(status: "failed", problem: I18n.t("admin.newsletters.problems.nobody_in_groups"))
    expect(newsletter.deliveries).to be_empty
  end

  it "can't be sent to groups before one is chosen" do
    subscribe("a@example.com")
    patch audience_admin_newsletter_path(newsletter), params: { audience: "groups" }
    post send_now_admin_newsletter_path(newsletter)
    expect(flash[:alert]).to be_present
    expect(newsletter.reload).to be_draft
  end

  it "keeps the groups in copies and repeats" do
    subscribe(member.email)
    newsletter.choose_audience!("groups", [group.id])
    expect(newsletter.copy!).to have_attributes(audience: "groups", groups: [group])

    newsletter.schedule!(at: 1.hour.from_now.strftime("%Y-%m-%dT%H:%M"), time_zone: "UTC", repeats: "weekly")
    travel_to(2.hours.from_now) { NewsletterCampaign.find(newsletter.id).start! }
    expect(NewsletterCampaign.find_by!(first_campaign_id: newsletter.id)).to have_attributes(status: "scheduled", audience: "groups", groups: [group])
  end

  it "ends a repeat when its groups are gone" do
    newsletter.choose_audience!("groups", [group.id])
    newsletter.schedule!(at: 1.hour.from_now.strftime("%Y-%m-%dT%H:%M"), time_zone: "UTC", repeats: "weekly")
    group.update!(archived_at: Time.current)
    travel_to(2.hours.from_now) { NewsletterCampaign.find(newsletter.id).start! }
    expect(newsletter.reload).to be_failed
    expect(NewsletterCampaign.where(first_campaign_id: newsletter.id)).to be_empty
  end

  it "says when readers couldn't open the demo the email links to" do
    newsletter.choose_audience!("groups", [group.id])
    get admin_newsletter_path(newsletter)
    expect(response.body).to include("links to a tester demo that is switched off or deleted")
    get admin_newsletter_path(NewsletterCampaign.create!(name: "Other", subject: "Hi", blocks: [{ type: "text", html: "<p>Hi</p>" }]))
    expect(response.body).not_to include("links to a tester demo")
  end

  it "says when the one song the email links to is closed, though another is open" do
    playlist = create(:playlist, :completed)
    open, shut = Array.new(2) do
      track = create(:track, playlist: playlist, stems_status: "ready")
      track.full_layers.attach(%w[kick bass].map { |name| { io: StringIO.new(name), filename: "part-#{name}.mp3", content_type: "audio/mpeg" } })
      SongDemo.create!(track: track, enabled: true)
    end
    shut.update!(enabled: false)
    message = ->(demo) do
      blocks = [{ type: "button", label: "Play", url: "https://blindjam.com/demo/#{demo.id}" }]
      get admin_newsletter_path(NewsletterCampaign.create!(name: "One", subject: "Hi", blocks: blocks))
      response.body
    end
    expect(message.call(shut)).to include("switched off or deleted")
    expect(message.call(open)).not_to include("switched off or deleted")
  end

  it "offers the promotional email as a start, with working pictures and links" do
    post admin_newsletters_path, params: { from: "spotify_preview" }
    made = NewsletterCampaign.last
    expect(made.subject).to eq(content[:subject])
    html = NewsletterMailer.preview(made).html_part.decoded
    expect(html.scan('href="https://blindjam.com/demo"').size).to eq(2)
    expect(html).to match(/demo-parts\.gif"[^>]* height="250"/)
    pictures = html.scan(%r{/email/([\w.-]+)}).flatten.uniq
    expect(pictures.reject { |name| Rails.public_path.join("email", name).file? }).to be_empty
    expect(html).not_to match(/lyrics/i)
  end
end
