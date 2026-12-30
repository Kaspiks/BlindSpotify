# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Songs from the song server", type: :request do
  include ActiveJob::TestHelper

  let(:owner) { create(:user, :admin) }
  let(:playlist) { create(:playlist, :completed, user: owner, spotify_url: "https://open.spotify.com/playlist/#{'a' * 22}") }
  let(:track) do
    create(:track, playlist: playlist, stems_status: "ready").tap do |track|
      %i[clip excerpt].each { |name| track.public_send(name).attach(io: StringIO.new(name.to_s), filename: "#{name}.mp3", content_type: "audio/mpeg") }
      track.layers.attach(io: StringIO.new("only drums"), filename: "drums.mp3", content_type: "audio/mpeg")
    end
  end

  before { allow(SongServer::Client).to receive(:configured?).and_return(true) }

  it "plays the stored clip and layers" do
    get track_preview_stream_path(track.token)
    expect(response.body).to eq("clip")
    get track_layer_path(track.token, "drums")
    expect(response.body).to eq("only drums")
    get track_layer_path(track.token, "vocals")
    expect(response).to have_http_status(:not_found)
  end

  it "gives the TV the layers of a split song" do
    track
    sign_in owner
    get room_random_track_path(create(:room, playlist: playlist, host: owner))
    expect(response.parsed_body["layers"]).to eq([{ "name" => "drums", "url" => track_layer_path(track.token, "drums") }])
  end

  it "leaves out songs without a year when the game is about years" do
    track.update!(release_year: nil)
    room = create(:room, playlist: playlist, host: owner)
    get room_random_track_path(room, with_year: 1)
    expect(response).to have_http_status(:forbidden)

    sign_in owner
    get room_random_track_path(room, with_year: 1)
    expect(response).to have_http_status(:not_found)

    track.update!(release_year: 1982)
    get room_random_track_path(room, with_year: 1)
    expect(response.parsed_body["release_year"]).to eq(1982)
  end

  it "lets the owner split the rest, stop, and see the page" do
    track.update!(stems_status: "failed")
    sign_in owner
    expect { post split_stems_playlist_path(playlist) }.to have_enqueued_job(SongServerJob)
    expect(track.reload.stems_status).to eq("waiting")
    get playlist_path(playlist)
    expect(response.body).to include(I18n.t("song_server.splitting"))
    delete split_stems_playlist_path(playlist)
    expect(playlist.reload.song_server_run).to be_nil
    get playlist_path(playlist)
    expect(response.body).to include(I18n.t("song_server.split_rest"))
  end

  it "keeps splitting to admins" do
    owner.update!(admin: false)
    sign_in owner
    expect { post split_stems_playlist_path(playlist) }.not_to have_enqueued_job(SongServerJob)
  end
end
