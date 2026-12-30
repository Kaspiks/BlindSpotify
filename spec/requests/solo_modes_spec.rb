# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Playing alone" do
  let(:user) { create(:user) }
  let(:playlist) { create(:playlist, :completed, user: user) }
  let(:years) { [1965, 1972, 1984, 1984, 1991, 2003, 2015] }
  let(:game) { user.games.last }

  before do
    years.each_with_index { |year, i| create(:track, playlist: playlist, release_year: year, title: "Tune #{"abcdefg"[i] * 6}", artist_name: "Band #{"hijklmn"[i] * 6}") }
    sign_in user
  end

  def start(mode, target: 5)
    post games_path, params: { game: { playlist_id: playlist.id, mode: mode, target: target } }
  end

  def answer(**params)
    post reveal_game_path(game), params: params
    game.reload
  end

  # Where the current song really belongs.
  def right_slot = game.card_tracks.count { |card| card.release_year <= game.current_track.release_year }

  it "offers the three games and remembers the last one" do
    get new_game_path
    expect(response.body).to include("Name it", "Timeline", "Name the year")
    start("year", target: 10)
    get new_game_path
    expect(Nokogiri::HTML(response.body).css("input[checked]").pluck("value")).to eq(%w[year 10])
  end

  it "wins a timeline by putting songs in their place" do
    start("timeline")
    expect(game).to have_attributes(cards_to_win: 5, cards: [an_instance_of(Integer)])

    4.times do
      hidden = game.current_track
      get game_path(game)
      expect(response.body).not_to include(hidden.title, hidden.artist_name)
      answer(slot: right_slot)
      expect(game.round["right"]).to be(true)
      get game_path(game)
      expect(response.body).to include(hidden.title, "The card is yours")
      post next_track_game_path(game)
      game.reload
    end
    expect(game).to be_completed
    get game_path(game)
    expect(response.body).to include("You got them all")
  end

  it "gives no card for a wrong place, and tells the right one" do
    start("timeline")
    game.update!(cards: [playlist.tracks.find_by!(release_year: 1972).id], track_order: playlist.tracks.where(release_year: [1965, 2003]).order(:release_year).ids)
    answer(slot: 1)
    expect(game).to have_attributes(cards: [an_instance_of(Integer)], round: include("right" => false, "around" => [nil, 1972]))
    get game_path(game)
    expect(response.body).to include("Not this time", "Before 1972")
  end

  it "accepts either order for songs of one year, and no place outside the row" do
    start("timeline")
    first, second = playlist.tracks.where(release_year: 1984).ids
    [0, 1].each do |slot|
      game.update!(cards: [first], track_order: [second], round: nil)
      expect(answer(slot: slot).round["right"]).to be(true)
    end
    ["2", "-1", "x", ""].each do |slot|
      game.update!(cards: [first], track_order: [second], round: nil)
      expect(answer(slot: slot).round["right"]).to be(false)
    end
  end

  it "gives the card for a year at most five off" do
    start("year")
    track = playlist.tracks.find_by!(release_year: 1991)
    { 1991 => true, 1986 => true, 1996 => true, 1985 => false, 1997 => false, "" => false }.each do |year, right|
      game.update!(cards: [], track_order: [track.id], round: nil)
      answer(year: year)
      expect(game.round["right"]).to be(right), year.to_s
      expect(game.cards).to eq(right ? [track.id] : [])
      get game_path(game)
      expect(response.body).to include({ 1991 => "Exactly right", 1986 => "5 years off", 1985 => "6 years off", "" => "Not this time" }.fetch(year, "years off"))
    end
  end

  it "counts only the first answer" do
    start("year")
    right = game.current_track.release_year
    answer(year: 1900)
    answer(year: right)
    expect(game).to have_attributes(cards: [], tracks_revealed: 1)
  end

  it "checks a typed title or artist, and opens the blind without one as before" do
    start("classic")
    answer(guess: game.current_track.title.downcase)
    expect(game).to have_attributes(named_right: 1, round: include("title" => true, "artist" => false))
    post next_track_game_path(game)
    game.reload
    answer
    expect(game.named_right).to eq(1)
    get game_path(game)
    expect(response.body).to include(game.current_track.title)
    expect(response.body).not_to include("Not this time")
  end

  it "leaves songs without a year out of the card games, and says when there are too few" do
    playlist.tracks.where.not(release_year: 1965).update_all(release_year: nil)
    expect { start("timeline") }.not_to change(Game, :count)
    expect(response.body).to include("needs songs with a year")
    start("year")
    expect(game).to have_attributes(total_tracks: 1, cards_to_win: 1)
  end

  it "answers with the changed parts of the page" do
    start("timeline")
    post reveal_game_path(game), params: { slot: right_slot }, as: :turbo_stream
    expect(response.body).to include('target="game-area"', "The card is yours", "2 of 5 cards")
  end
end
