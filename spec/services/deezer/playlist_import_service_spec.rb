# frozen_string_literal: true

require "rails_helper"

RSpec.describe Deezer::PlaylistImportService do
  let(:user) { create(:user) }
  let(:genre) { create(:classification_value) }
  let(:client) do
    instance_double(Deezer::Client,
                    playlist: { "title" => "Name on Deezer", "description" => "Words on Deezer", "picture_medium" => "https://example.com/p.jpg" },
                    playlist_tracks: [{ "id" => 1, "title" => "Paper Boats", "artist" => { "name" => "The Harbour" }, "preview" => "https://example.com/1.mp3" }])
  end

  before { allow(Deezer::Client).to receive(:new).and_return(client) }

  # The way the page does it: the form saves the playlist, then the import runs.
  def import(**typed)
    playlist = user.playlists.build
    Playlists::Form.new(playlist).create({ genre_id: genre.id, name: "", playlist_url: "https://www.deezer.com/playlist/4676818664" }.merge(typed))
    expect(described_class.new(playlist).call).to be_success
    playlist.reload
  end

  it "keeps the name and description somebody typed" do
    playlist = import(name: "Friday songs", description: "For the car")
    expect(playlist).to have_attributes(name: "Friday songs", description: "For the car", import_status: "completed")
    expect(playlist.tracks.pluck(:title)).to eq(["Paper Boats"])
  end

  it "takes them from Deezer when they were left empty" do
    expect(import).to have_attributes(name: "Name on Deezer", description: "Words on Deezer")
    expect(import(name: "  ").name).to eq("Name on Deezer")
  end

  it "keeps a new name when the songs are imported again" do
    playlist = import
    playlist.update!(name: "Renamed later")
    expect(described_class.new(playlist).call).to be_success
    expect(playlist.reload.name).to eq("Renamed later")
  end
end
