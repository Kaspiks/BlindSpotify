# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Sound of a round" do
  let(:user) { create(:user) }
  let(:playlist) { create(:playlist, :completed, user: user, full_song_import: true) }
  let(:sound) { Random.new(1).bytes(1000) }
  let(:track) do
    create(:track, playlist: playlist, stems_status: "ready", duration_seconds: 200).tap do |track|
      track.full_layers.attach(io: StringIO.new(sound), filename: "part-bass.mp3", content_type: "audio/mpeg")
    end
  end
  let(:room) { create(:room, host: user, playlist: playlist, listen_seconds: 0) }

  def fetch_part(range)
    get room_audio_path(room, track.token, "bass"), headers: { "Range" => range }.compact
  end

  before { sign_in user }

  it "comes in pieces that make the whole song" do
    fetch_part("bytes=0-299")
    expect(response).to have_http_status(:partial_content)
    expect(response.headers).to include("Content-Range" => "bytes 0-299/1000", "Cache-Control" => "private, no-store")
    first = response.body
    fetch_part("bytes=300-")
    expect(response.headers["Content-Range"]).to eq("bytes 300-999/1000")
    expect(first.b + response.body.b).to eq(sound)
  end

  it "comes in one piece without a range, and refuses one outside the song" do
    fetch_part(nil)
    expect(response).to have_http_status(:ok)
    expect(response.body.b).to eq(sound)
    fetch_part("bytes=5000-6000")
    expect(response).to have_http_status(:range_not_satisfiable)
  end

  it "gives no piece to somebody who is not in the room" do
    sign_in create(:user)
    fetch_part("bytes=0-299")
    expect(response).to have_http_status(:forbidden)
  end

  it "plays the song itself when it has only one group of parts" do
    get room_random_track_path(create(:room, host: user, playlist: track.playlist, listen_seconds: 0))
    expect(response.parsed_body).to include("layers" => [], "mixer" => false)
    expect(response.parsed_body["preview_url"]).to be_present
  end
end
