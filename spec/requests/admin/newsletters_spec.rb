# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Newsletters in the admin area" do
  include ActiveJob::TestHelper

  let(:mails) { ActionMailer::Base.deliveries }
  let(:blocks) { [{ id: "a", type: "heading", text: "Hello there" }] }
  let(:newsletter) { NewsletterCampaign.create!(name: "News", subject: "Hi", blocks: blocks) }

  before do
    mails.clear
    sign_in create(:user, :admin)
  end

  def picture(bytes, name, type)
    Rack::Test::UploadedFile.new(StringIO.new(bytes), type, original_filename: name)
  end

  it "goes from a ready-made template to a sent newsletter" do
    NewsletterSubscriber.create!(email: "fan@example.com", confirmed_at: Time.current)
    post admin_email_templates_path, params: { from: "announcement" }
    template = NewsletterTemplate.last
    follow_redirect!
    expect(response.body).to include("Put BlindJam on the TV")

    post admin_newsletters_path, params: { from: "template-#{template.id}" }
    campaign = NewsletterCampaign.last
    expect(campaign.blocks).to eq(template.blocks)
    [admin_newsletters_path, admin_newsletter_path(campaign), edit_admin_newsletter_path(campaign), new_admin_newsletter_path, new_admin_email_template_path, admin_email_templates_path, admin_newsletter_subscribers_path].each do |path|
      get path
      expect(response).to have_http_status(:ok), path
      expect(response.body).not_to match(/translation missing/i), path
    end

    perform_enqueued_jobs { post send_now_admin_newsletter_path(campaign), params: { time_zone: "Europe/Riga" } }
    expect(mails.map(&:to)).to eq([["fan@example.com"]])
    get admin_newsletter_path(campaign)
    expect(response.body).to include("Sent, of 1")
    get edit_admin_newsletter_path(campaign)
    expect(response).to redirect_to(admin_newsletter_path(campaign))
  end

  it "saves while somebody writes, and notices another window" do
    patch admin_newsletter_path(newsletter), params: { email: { name: "News", subject: "New", preheader: "", sender_name: "Us", tracking: false, blocks: blocks, lock_version: 0 } }, as: :json
    expect(response).to have_http_status(:ok)
    version = response.parsed_body["lock_version"]
    expect(newsletter.reload).to have_attributes(subject: "New", sender_name: "Us", tracking: false)

    patch admin_newsletter_path(newsletter), params: { email: { name: "News", subject: "Old window", blocks: blocks, lock_version: 0 } }, as: :json
    expect(response).to have_http_status(:conflict)
    patch admin_newsletter_path(newsletter), params: { email: { name: "News", subject: "", blocks: [], lock_version: version } }, as: :json
    expect(response).to have_http_status(:ok)
    expect(newsletter.reload.blocks).to eq([])
    patch admin_newsletter_path(newsletter), params: { email: { name: "", lock_version: newsletter.lock_version } }, as: :json
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "refuses changes once it is on its way" do
    newsletter.update_columns(status: "sending")
    patch admin_newsletter_path(newsletter), params: { email: { name: "x", subject: "x", blocks: [], lock_version: 0 } }, as: :json
    expect(response).to have_http_status(:conflict)
    delete admin_newsletter_path(newsletter)
    expect(NewsletterCampaign).to exist(newsletter.id)
  end

  it "draws the email from what is in the editor, cleaned" do
    post admin_email_previews_path(editing: 1), params: { email: { subject: "S", blocks: [{ type: "text", html: "<p>Hi<script>x</script></p>" }, { type: "banner" }] } }, as: :json
    expect(response.body).to include("<p", "Hi", "data-block-id", I18n.t("emails.editor.empty_banner"))
    expect(response.body).not_to include("<script")
  end

  it "sends a test to one address and counts nothing" do
    post test_admin_newsletter_path(newsletter), params: { email: "me@example.com" }
    expect(mails.map { |mail| [mail.to, mail.subject] }).to eq([[["me@example.com"], "[Test] Hi"]])
    expect(mails.last.html_part.decoded).not_to include("/newsletter/o/")
    expect(NewsletterDelivery.count).to eq(0)
  end

  it "schedules and cancels" do
    post schedule_admin_newsletter_path(newsletter), params: { scheduled_at: 2.days.from_now.strftime("%FT%H:%M"), time_zone: "Europe/Riga", repeats: "weekly" }
    expect(newsletter.reload).to be_scheduled
    get admin_newsletter_path(newsletter)
    expect(response.body).to include("every week", "Cancel sending")
    post cancel_admin_newsletter_path(newsletter)
    expect(newsletter.reload).to be_draft
    post schedule_admin_newsletter_path(newsletter), params: { scheduled_at: "2020-01-01T10:00", time_zone: "UTC" }
    expect(flash[:alert]).to include("already passed")
  end

  it "takes pictures by what is in the file, and shows them to everybody" do
    png = Rails.public_path.join("email/logo.png").binread
    post admin_email_images_path, params: { file: picture(png, "x.txt", "text/plain") }
    path = response.parsed_body["path"]
    expect(path).to end_with(".png")
    sign_out :user
    get path
    expect(response).to have_http_status(:ok)
    expect(response.media_type).to eq("image/png")
    expect(response.headers["X-Content-Type-Options"]).to eq("nosniff")
    expect(response.body.b).to eq(png)
    get path.sub(".png", ".gif")
    expect(response).to have_http_status(:not_found)
  end

  it "refuses files that only pretend to be pictures" do
    ["<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>", "<html><script>x</script></html>", "MZ\x90"].each do |bytes|
      post admin_email_images_path, params: { file: picture(bytes, "x.png", "image/png") }
      expect(response).to have_http_status(:unprocessable_content)
    end
    post admin_email_images_path
    expect(response).to have_http_status(:unprocessable_content)
    expect(NewsletterImage.count).to eq(0)
  end

  it "keeps blocks for later, cleaned" do
    post admin_email_saved_blocks_path, params: { name: "Foot", block: { type: "text", html: "<p onclick=x>Bye</p>" } }, as: :json
    expect(response.parsed_body["block"]["html"]).to eq("<p>Bye</p>")
    delete admin_email_saved_block_path(response.parsed_body["id"])
    expect(NewsletterSavedBlock.count).to eq(0)
  end

  it "takes people off the list and forgets them, but keeps the numbers" do
    fan = NewsletterSubscriber.create!(email: "fan@example.com", confirmed_at: Time.current, source: "home")
    newsletter.deliveries.create!(subscriber: fan, status: "sent")
    get admin_newsletter_subscribers_path(state: "active", q: "FAN@")
    expect(response.body).to include("fan@example.com", "Home page")
    get admin_newsletter_subscribers_path(q: "%")
    expect(response.body).not_to include("fan@example.com")
    post unsubscribe_admin_newsletter_subscriber_path(fan)
    expect(fan.reload.stop_reason).to eq("removed")
    delete admin_newsletter_subscriber_path(fan)
    expect(NewsletterSubscriber.count).to eq(0)
    expect(newsletter.counts).to include(sent: 1)
  end

  it "counts opens and clicks, and sends people only where the newsletter says" do
    fan = NewsletterSubscriber.create!(email: "fan@example.com", confirmed_at: Time.current)
    newsletter.update!(blocks: [{ type: "button", label: "Go", url: "https://example.org/a?b=1&c=2" }])
    perform_enqueued_jobs { newsletter.send_now! }
    html = mails.last.html_part.decoded
    expect(html).not_to include("https://example.org")
    get URI(html[%r{http://[^"]+/newsletter/o/[^"]+}]).path
    expect(response.media_type).to eq("image/gif")
    expect(newsletter.counts).to include(opened: 1, clicked: 0)

    link = Nokogiri::HTML(html).css("a").find { |a| a.text == "Go" }["href"]
    2.times { get URI(link).path }
    expect(response).to redirect_to("https://example.org/a?b=1&c=2")
    expect(NewsletterCampaign.find(newsletter.id).counts).to include(opened: 1, clicked: 1)
    get "/newsletter/c/#{Base64.urlsafe_encode64('[1,"https://evil.example"]')}--abc"
    expect(response).to redirect_to("/")
    expect(fan.reload).to be_active
  end
end
