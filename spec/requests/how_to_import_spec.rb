# frozen_string_literal: true

require "rails_helper"

RSpec.describe "How to import", type: :request do
  let(:folder) { Pathname(Dir.mktmpdir) }
  let(:page) { Nokogiri::HTML(response.body) }
  let(:sources) { page.css("video source").pluck("src") }

  before { allow(HowToImportController).to receive(:member_film) { |cut| folder.join("#{cut}.mp4") } }
  after { folder.rmtree }

  def add_films = HowToPlayController::CUTS.each { |cut| folder.join("#{cut}.mp4").write("film of #{cut}") }

  it "shows visitors the film with BlindJam's own tune" do
    add_films
    get how_to_import_path
    expect(response).to have_http_status(:ok)
    expect(sources).to all(start_with("/films/how-to-import-"))
    sources.each { |file| expect(Rails.public_path.join(file.delete_prefix("/"))).to exist }
    expect(page.css(".film-step").size).to eq(HowToPlayHelper::IMPORT_FILM_STEPS.size)
    expect(response.body).not_to match(/translation missing/i)
  end

  it "keeps the commercial version from visitors" do
    add_films
    get how_to_import_film_path("wide")
    expect(response.location).to end_with(new_user_session_path)
  end

  it "gives people who are signed in the commercial version, in pieces too" do
    add_films
    sign_in create(:user)
    get how_to_import_path
    expect(sources).to eq([how_to_import_film_path("tall"), how_to_import_film_path("wide")])
    get how_to_import_film_path("wide"), headers: { "Range" => "bytes=0-3" }
    expect(response).to have_http_status(:partial_content)
    expect(response.body).to eq("film")
    expect(response.headers["Cache-Control"]).to include("no-store")
  end

  it "falls back to the public film when the other one is not on the server" do
    sign_in create(:user)
    get how_to_import_path
    expect(sources).to all(start_with("/films/how-to-import-"))
    get how_to_import_film_path("tall")
    expect(response).to have_http_status(:not_found)
  end

  it "is linked where playlists are imported" do
    Access::Setup.call
    sign_in create(:user)
    get new_playlist_path
    expect(page.at_css("a[href='#{how_to_import_path}']")).to be_present
  end
end
