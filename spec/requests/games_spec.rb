# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Games" do
  let(:user) { create(:user) }
  let(:theirs) { create(:track, playlist: create(:playlist, :completed)).playlist }

  before { sign_in user }

  it "cannot be made with the playlist of somebody else" do
    expect { post games_path, params: { game: { playlist_id: theirs.id } } }.not_to change(Game, :count)
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "leaves the playlist alone when a game is deleted" do
    game = user.games.create!(playlist: theirs)
    game.destroy!
    expect(Playlist).to exist(theirs.id)
  end
end
