# frozen_string_literal: true

require "rails_helper"

RSpec.describe "The years of a playlist", type: :request do
  let(:owner) { create(:user) }
  let(:playlist) { create(:playlist, :completed, :with_deezer, user: owner) }
  let!(:dated) { create(:track, playlist: playlist, title: "Dated", release_year: 1999, position: 1) }
  let!(:undated) { create(:track, playlist: playlist, title: "Undated", release_year: nil, position: 2) }
  let(:page) { Nokogiri::HTML(response.body) }

  before { Access::Setup.call }

  def save(years) = patch(playlist_years_path(playlist), params: { years: years })

  it "offers it to the owner, and says how many are missing" do
    sign_in owner
    get playlist_path(playlist)
    expect(page.css("a[href='#{edit_playlist_years_path(playlist)}']").size).to eq(2)
    expect(response.body).to include("1 song has no year")
    expect(response.body).not_to include("translation_missing", "Translation missing")
  end

  it "lists the missing ones first" do
    sign_in owner
    get edit_playlist_years_path(playlist)
    expect(page.css(".song-title").map(&:text)).to eq(%w[Undated Dated])
    expect(page.at_css("#year-#{dated.id}")["value"]).to eq("1999")
  end

  it "adds, corrects and takes away years" do
    sign_in owner
    save(undated.id => " 2004 ", dated.id => "2001")
    expect(response).to redirect_to(playlist_path(playlist))
    expect(flash[:notice]).to eq("2 years saved.")
    expect([undated, dated].map { |track| track.reload.release_year }).to eq([2004, 2001])

    save(dated.id => "")
    expect(dated.reload.release_year).to be_nil
    expect(undated.reload.release_year).to eq(2004)
  end

  it "saves nothing when one is not a year, and keeps what was typed" do
    sign_in owner
    ["99", "1899", (Date.current.year + 1).to_s, "abcd"].each do |wrong|
      save(undated.id => wrong, dated.id => "2001")
      expect(response).to have_http_status(422)
      field = page_of(response).at_css("#year-#{undated.id}")
      expect(field["value"]).to eq(wrong)
      expect(field["aria-invalid"]).to eq("true")
      expect(dated.reload.release_year).to eq(1999)
    end
  end

  it "never touches songs of another playlist" do
    other = create(:track, playlist: create(:playlist, :completed, user: create(:user)), release_year: 1990)
    sign_in owner
    save(other.id => "2001")
    expect(other.reload.release_year).to eq(1990)
  end

  it "is not for others, even when they may play the playlist" do
    playlist.update!(shared: true)
    sign_in create(:user)
    get playlist_path(playlist)
    expect(response.body).not_to include(edit_playlist_years_path(playlist))
    save(undated.id => "2004")
    expect(undated.reload.release_year).to be_nil
  end

  it "waits until the import is done" do
    playlist.update!(import_status: "importing")
    sign_in owner
    save(undated.id => "2004")
    expect(undated.reload.release_year).to be_nil
  end

  it "keeps a year the owner wrote while the years were being looked up" do
    itunes = instance_double(Itunes::SearchService)
    allow(Itunes::SearchService).to receive(:new).and_return(itunes)
    allow_any_instance_of(Tracks::EnrichOriginalReleaseYearsJob).to receive(:sleep)
    undated.update!(isrc: nil)
    allow(itunes).to receive(:release_year) { Track.where(id: undated.id).update_all(release_year: 2004); 1980 }
    Tracks::EnrichOriginalReleaseYearsJob.new.perform(playlist.id)
    expect(undated.reload.release_year).to eq(2004)
  end

  describe "with an AI" do
    let(:list) { Playlists::YearList.new(playlist.tracks.ordered) }
    let(:copied) { JSON.parse(list.to_prompt[/\[.*\]/m]) }

    def fill(answer, years = {}) = patch(playlist_years_path(playlist), params: { fill: "1", answer: answer, years: years })

    it "copies every song, the ones without a year with an empty one" do
      expect(copied).to eq([{ "id" => dated.id, "song" => "Dated", "artist" => dated.artist_name, "year" => 1999 },
                            { "id" => undated.id, "song" => "Undated", "artist" => undated.artist_name, "year" => "" }])
      sign_in owner
      get edit_playlist_years_path(playlist)
      # On the page the ones without a year come first.
      on_page = JSON.parse(page.at_css("[data-clipboard-target=source]").text[/\[.*\]/m])
      expect(on_page).to eq(copied.reverse)
    end

    it "fills the fields from the answer, and saves only after a look" do
      sign_in owner
      answer = "Sure! ```json\n#{JSON.generate(copied.map { |row| row.merge("year" => row["year"] == "" ? "2004" : 2001) })}\n``` Anything else?"
      fill(answer)
      expect(page.at_css("#year-#{undated.id}")["value"]).to eq("2004")
      expect(page.at_css("#year-#{dated.id}")["value"]).to eq("2001")
      expect(page.css(".tag").map(&:text)).to eq(["New", "Was 1999"])
      expect(dated.reload.release_year).to eq(1999)
    end

    it "takes the short form too, and keeps out what is empty, impossible or not in the playlist" do
      years = ->(rows) { list.read(JSON.generate(rows)).years }
      expect(years.call([{ song: " undated", year: 2004 }])).to eq(undated.id => 2004)
      expect(years.call([{ song: "Undated", year: "" }, { song: "Dated", year: 3000 }, { song: "Other", id: dated.id, year: 2001 }, 5])).to eq({})
      create(:track, playlist: playlist, title: "Undated", artist_name: "Somebody else", position: 3)
      expect(Playlists::YearList.new(playlist.tracks.reload).read(JSON.generate([{ song: "Undated", year: 2004 }])).years).to eq({})
    end

    it "says so when the answer can't be used, and keeps it" do
      sign_in owner
      ["no list", "[{]", "[]"].each do |answer|
        fill(answer, undated.id => "2010")
        shown = page_of(response)
        expect(shown.at_css("#answer-error")).to be_present
        expect(shown.at_css("#answer").text).to include(answer)
        expect(shown.at_css("#year-#{undated.id}")["value"]).to eq("2010")
      end
    end

    it "works the same in the admin area" do
      sign_in create(:user, :admin)
      get admin_playlist_path(playlist)
      expect(page.at_css("[data-clipboard-target=source]").text).to include('"year": ""')

      send_answer = ->(answer) { patch(admin_playlist_release_years_path(playlist), params: { admin_playlists_release_years_actions_form: { release_years: answer } }) }
      send_answer.call("not a list")
      expect(flash[:alert]).to be_present
      send_answer.call(JSON.generate(copied.map { |row| row.merge("year" => 2004) }))
      expect(undated.reload.release_year).to eq(2004)
    end
  end

  def page_of(response) = Nokogiri::HTML(response.body)
end
