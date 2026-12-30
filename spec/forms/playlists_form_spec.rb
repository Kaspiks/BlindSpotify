# frozen_string_literal: true

require "rails_helper"

RSpec.describe Playlists::Form do
  include ActiveJob::TestHelper

  let(:admin) { create(:user, :admin) }
  let(:genre) { create(:classification_value) }
  let(:spotify) { "https://open.spotify.com/intl-lv/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc" }

  before { allow(SongServer::Client).to receive(:configured?).and_return(true) }

  def form_for(user, url, **extra)
    form = described_class.new(user.playlists.build)
    [form, form.create({ genre_id: genre.id, name: "", playlist_url: url }.merge(extra))]
  end

  it "starts a song server import for a Spotify link" do
    result = nil
    expect { result = form_for(admin, spotify, split_stems: "1") }.to have_enqueued_job(SongServerJob)
    expect(result.last).to be(true)
    expect(result.first.object).to have_attributes(
      spotify_url: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", stems_enabled: true, deezer_id: nil
    )
  end

  it "keeps Spotify import to admins" do
    form, saved = form_for(create(:user), spotify)
    expect(saved).to be(false)
    expect(form.errors.of_kind?(:playlist_url, :spotify_unavailable)).to be(true)
  end

  it "still imports from Deezer, and refuses other links" do
    expect { form_for(create(:user), "https://www.deezer.com/playlist/4676818664") }.to have_enqueued_job(PlaylistImportJob)
    form, saved = form_for(admin, "https://example.com/playlist")
    expect(saved).to be(false)
    expect(form.errors.of_kind?(:playlist_url, :invalid)).to be(true)
  end
end
