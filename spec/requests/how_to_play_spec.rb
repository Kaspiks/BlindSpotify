# frozen_string_literal: true

require "rails_helper"

RSpec.describe "How to play", type: :request do
  let(:page) { Nokogiri::HTML(response.body) }
  let(:sources) { page.css("video source").pluck("src") }
  let(:folder) { Pathname(Dir.mktmpdir) }

  before { allow(HowToPlayController).to receive(:tester_film) { |cut| folder.join("#{cut}.mp4") } }
  after { FileUtils.remove_entry(folder) }

  it "is open to everybody" do
    get how_to_play_path
    expect(response).to have_http_status(:ok)
    expect(page.at_css("h1").text).to eq("How to play")
    expect(page.css(".film-step").size).to eq(HowToPlayHelper::FILM_STEPS.size)
    expect(response.body).not_to include("Translation missing", "translation_missing")
  end

  it "shows the film on the front page to people who are not signed in" do
    get root_path
    expect(page.at_css("#how .film video")).to be_present
    expect(page.at_css("a[href='#how']")).to be_present
  end

  it "links to it for signed-in people" do
    sign_in create(:user)
    get root_path
    expect(page.css("a[href='#{how_to_play_path}']")).to be_present
  end

  it "has a step for every text, in order and inside the film" do
    times = HowToPlayHelper::FILM_STEPS.values
    expect(times).to eq(times.sort.uniq)
    expect(times.last).to be < HowToPlayHelper::FILM_SECONDS
    expect(I18n.t("home.film.steps").keys).to eq(HowToPlayHelper::FILM_STEPS.keys)
  end

  it "has every file it asks for" do
    get how_to_play_path
    expect(sources.size).to eq(2)
    expect(sources).to all(satisfy { |file| Rails.public_path.join(file.delete_prefix("/")).file? })
  end

  describe "the version with a real song" do
    let(:tester) { create(:user) }

    before do
      folder.join("wide.mp4").binwrite("0123456789")
      allow(SongDemo).to receive(:open_to?) { |user| user == tester }
    end

    it "is not shown or sent to visitors" do
      get how_to_play_path
      expect(sources).to all(start_with("/films/"))
      get how_to_play_film_path("wide")
      expect(response.location).to end_with(new_user_session_path)
    end

    it "is not shown or sent to other players" do
      sign_in create(:user)
      get how_to_play_path
      expect(sources).to all(start_with("/films/"))
      get how_to_play_film_path("wide")
      expect(response).to have_http_status(:forbidden)
      expect(response.body).to be_empty
    end

    it "has its own steps and covers, for testers only" do
      folder.join("tall.mp4").binwrite("0123456789")
      seconds = -> { Nokogiri::HTML(response.body).css("[data-seconds]").map { |step| step["data-seconds"].to_f } }

      get how_to_play_path
      expect(seconds.call).to eq(HowToPlayHelper::FILM_STEPS.values.map(&:to_f))
      expect(response.body).not_to include("testers")

      sign_in tester
      get how_to_play_path
      expect(seconds.call).to eq(HowToPlayHelper::TESTER_FILM_STEPS.values.map(&:to_f))
      expect(seconds.call).to eq(seconds.call.sort)
      expect(response.body).to include("how-to-play-wide-testers", "how-to-play-tall-testers")
    end

    it "is on the front page for signed-in testers only" do
      folder.join("tall.mp4").binwrite("0123456789")
      sign_in create(:user)
      get root_path
      expect(response.body).not_to include("<video")

      sign_in tester
      get root_path
      expect(page.css("#how video source").pluck("src")).to eq([how_to_play_film_path("tall"), how_to_play_film_path("wide")])
    end

    it "is open to every visitor only while an admin has turned that on" do
      folder.join("tall.mp4").binwrite("0123456789")
      expect(Setting.find_by!(key: "test_film_for_everybody").typed_value).to be(false)
      admin = create(:user, :admin)
      sign_in admin
      patch admin_setting_path(Setting.find_by!(key: "test_film_for_everybody")), params: { setting: { value: "true" } }
      sign_out admin

      get root_path
      expect(page.css("#how video source").pluck("src")).to eq([how_to_play_film_path("tall"), how_to_play_film_path("wide")])
      get how_to_play_film_path("wide")
      expect(response.body).to eq("0123456789")

      Setting.set("test_film_for_everybody", false)
      get how_to_play_film_path("wide")
      expect(response.location).to end_with(new_user_session_path)
    end

    it "plays for testers, in pieces, and is not kept by anybody in between" do
      sign_in tester
      get how_to_play_path
      expect(sources).to eq(["/films/how-to-play-tall-#{HowToPlayHelper::FILM_VERSION}.mp4", how_to_play_film_path("wide")])

      get how_to_play_film_path("wide")
      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("video/mp4")
      expect(response.body).to eq("0123456789")
      expect(response.headers["Cache-Control"]).to include("private", "no-store")

      get how_to_play_film_path("wide"), headers: { "Range" => "bytes=2-4" }
      expect(response).to have_http_status(:partial_content)
      expect(response.headers["Content-Range"]).to eq("bytes 2-4/10")
      expect(response.body).to eq("234")
    end

    it "says so when there is no such film" do
      sign_in tester
      get how_to_play_film_path("tall")
      expect(response).to have_http_status(:not_found)
    end
  end
end
