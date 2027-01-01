# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Full-song playlists", type: :request do
  include ActiveJob::TestHelper

  let(:admin) { create(:user, :admin) }
  let(:genre) { create(:classification_value) }
  let(:client) { instance_double(SongServer::Client, start_import: nil, delete: nil, stop_if_idle: "stopped") }

  around { |example| Dir.mktmpdir { |dir| @dir = dir; example.run } }

  before do
    allow(SongServer::Client).to receive(:configured?).and_return(true)
    allow(SongServer::Client).to receive(:new).and_return(client)
    allow(SongServer::Library).to receive(:root).and_return(Pathname.new(@dir))
    allow(SongServer::SpotifyList).to receive(:call).and_return(["Rehearsals", [
      { "artist" => "Bad", "title" => "Recording", "duration" => 66 },
      { "artist" => "Artist", "title" => "Recording", "duration" => 66 }
    ]])
    allow(SongServer::SongDetailsService).to receive(:call).and_return({ album_cover_url: "https://covers.example/1.jpg", isrc: "X1" })
    sign_in admin
  end

  def upload(*files)
    post playlists_path, params: { playlists_form: { full_song_import: "1", playlist_url: "spotify:playlist:#{'a' * 22}", genre_id: genre.id, source_files: files } }
  end

  def invalid_file
    path = File.join(@dir, "Bad - Recording.mp3")
    File.write(path, "invalid")
    Rack::Test::UploadedFile.new(path, "audio/mpeg")
  end

  it "offers a separate multipart form only to admins with a configured relay" do
    get new_playlist_path
    expect(response.body).to include(new_playlist_path(source: "spotify"))
    get new_playlist_path(source: "spotify")
    expect(response.body).to include("multipart/form-data", "playlists_form[source_files][]")
    expect(response.body).to include("playlists_form[playlist_url]")
    allow(SongServer::Client).to receive(:configured?).and_return(false)
    get new_playlist_path(source: "spotify")
    expect(response.body).not_to include("playlists_form[source_files][]")
    expect { upload(invalid_file) }.not_to change(Playlist, :count)
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "rejects a forged file import by a regular user" do
    sign_in create(:user)
    expect { upload(invalid_file) }.not_to change(Playlist, :count)
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "stops when there is no usable audio" do
    perform_enqueued_jobs(only: SongServerJob) { upload(invalid_file) }
    playlist = admin.playlists.sole
    expect(playlist).to have_attributes(import_status: "failed", song_server_run: nil, tracks_count: 0)
    expect(playlist.import_error).to include("Bad – Recording")
    expect(playlist.source_files).not_to be_attached
  end

  it "imports full MP3s from Audphyo as they finish, skips failures, and sends complete audio to Colab" do
    song = { "n" => 0, "title" => "Recording", "artist" => "Artist", "duration" => 66 }
    other = song.merge("n" => 1, "title" => "Missing", "status" => "error")
    pending = { "playlist" => "Audphyo", "status" => "running", "tracks" => [song.merge("status" => "queued"), other] }
    ready = pending.merge("tracks" => [song.merge("status" => "done", "file" => "000.mp3"), other])
    expect(SongServer::SpotifyList).not_to receive(:call)
    expect(client).to receive(:start_import).with("https://open.spotify.com/playlist/#{'a' * 22}", library_owner: admin.id)
                                           .once.and_return("playlist")
    allow(client).to receive(:job).with("playlist").and_return({ "status" => "queued" }, pending, pending, ready, ready.merge("status" => "done"))
    expect(client).to receive(:download).with("playlist", "000.mp3", to: anything) do |_, _, to:|
      SongServer::Audio.run("-f", "lavfi", "-i", "sine=frequency=300:duration=66", to)
    end
    flac = File.join(@dir, "source.flac")
    expect(client).to receive(:start_split).once do |path, title:|
      expect(title).to eq("Artist - Recording")
      expect(File.binread(path, 4)).to eq("fLaC")
      expect(SongServer::Audio.levels(path).size).to be >= 66
      FileUtils.cp(path, flac)
      "gpu"
    end
    allow(client).to receive(:job).with("gpu").and_return("status" => "done", "stems" => %w[vocals drums], "model" => "echo")
    allow(client).to receive(:download).with("gpu", anything, any_args) { |_, _, to:, **| FileUtils.cp(flac, to); to }

    perform_enqueued_jobs(only: SongServerJob) { upload }
    playlist = admin.playlists.sole
    expect(playlist).to have_attributes(name: "Audphyo", import_status: "completed", song_server_import: nil, song_server_error: nil)
    expect(playlist.import_error).to eq("Artist – Missing")
    expect(playlist.tracks.sole).to have_attributes(position: 1, stems_status: "ready")
    expect(client).to have_received(:delete).with("playlist").once
    expect(client).to have_received(:stop_if_idle).once
  end

  it "checks track identity after a lost import job and never splits a different song" do
    song = { "n" => 0, "title" => "Recording", "artist" => "Artist", "duration" => 66, "status" => "done", "file" => "000.mp3" }
    allow(client).to receive(:start_import).and_return("first", "replacement")
    allow(client).to receive(:job).with("first").and_return("status" => "done", "tracks" => [song])
    allow(client).to receive(:download).with("first", "000.mp3", to: anything).and_raise(SongServer::Client::NotFound)
    allow(client).to receive(:job).with("replacement").and_return("status" => "done", "tracks" => [song.merge("title" => "Different")])
    expect(client).not_to receive(:start_split)
    perform_enqueued_jobs(only: SongServerJob) { upload }
    expect(admin.playlists.sole.import_error).to include("The playlist changed")
    expect(client).to have_received(:delete).with("replacement")
  end

  it "processes a full video export, keeps the original stems and serves only short game layers" do
    video = File.join(@dir, "Artist - Recording.mp4")
    SongServer::Audio.run("-f", "lavfi", "-i", "sine=frequency=300:duration=66", "-metadata", "date=2021", video)
    expect { upload(invalid_file, Rack::Test::UploadedFile.new(video, "video/mp4")) }.to have_enqueued_job(SongServerJob)
    playlist = admin.playlists.sole
    expect(response).to redirect_to(playlist)
    expect(playlist.spotify?).to be(true)

    original = File.join(@dir, "relay.flac")
    allow(client).to receive(:start_split) do |file, title:|
      expect(title).to eq("Artist - Recording")
      FileUtils.cp(file, original)
      expect(SongServer::Audio.levels(file).size).to be >= 66
      "gpu"
    end
    allow(client).to receive(:job).with("gpu").and_return(
      "status" => "done", "stems" => %w[vocals backing_vocals drums kick], "model" => "echo",
      "sample_rate" => 44_100, "warnings" => ["Partial drum kit"], "drive_files" => { "kick" => "drive-id" }
    )
    allow(client).to receive(:download) do |job, name, to:, drive_id: nil|
      expect(drive_id).to eq("drive-id") if name == "kick.flac"
      FileUtils.cp(original, to)
      to
    end
    # Simulate the async adapter losing the next job after the first file.
    perform_enqueued_jobs(only: SongServerJob)
    expect(playlist.reload.tracks_to_import).to eq(2)
    perform_enqueued_jobs(only: SongServerJob)
    expect(playlist.reload.import_cursor).to eq(1)
    playlist.update!(song_server_seen_at: 20.minutes.ago)
    perform_enqueued_jobs(only: SongServerJob) { post import_playlist_path(playlist) }
    expect(client).to have_received(:delete).with("gpu").ordered
    expect(client).to have_received(:stop_if_idle).once.ordered
    expect(playlist.reload).to have_attributes(import_status: "completed", song_server_run: nil, song_server_error: nil)
    expect(playlist.import_error).to include("Bad – Recording")
    expect(playlist.source_files).not_to be_attached
    track = playlist.tracks.sole
    expect(track).to have_attributes(position: 2, release_year: 2021, stems_status: "ready", stems_warnings: "Partial drum kit")
    expect(track.clip_start_seconds).to be_a(Integer)
    expect(track.layer_names).to eq(%w[drums vocals])
    expect(track.full_song.filename.to_s).to eq("full.mp3")
    expect(track.stems.size).to eq(4)
    stem = track.stems.find_by!(name: "kick")
    expect(stem).to have_attributes(separator_model: "echo", sample_rate: 44_100)
    [track.clip, *track.layers].each do |audio|
      audio.open { |file| expect(SongServer::Audio.levels(file.path).size).to be_within(1).of(30) }
    end
    get playlist_path(playlist)
    expect(response.body).to include("Partial drum kit", download_stem_playlist_path(playlist, stem))
    get download_stem_playlist_path(playlist, stem)
    expect(response.body.b).to eq(File.binread(original))
    get track_layer_path(track.token, "kick")
    expect(response).to have_http_status(:not_found)
    verify_game_audio(playlist, track)
    admin.update!(admin: false)
    get download_stem_playlist_path(playlist, stem)
    expect(response).to have_http_status(:redirect)
  end

  def verify_game_audio(playlist, track)
    get new_game_path
    expect(response.body).to include("game[listen_seconds]")
    post games_path, params: { game: { playlist_id: playlist.id, listen_seconds: 15 } }
    game = admin.games.sole
    get game_path(game)
    expect(response.body).to include(game_audio_path(game, track.token))
    get game_audio_path(game, track.token, listen_seconds: 0)
    expect_play_time(15)
    create(:room, host: admin)
    get new_room_path(playlist_id: playlist.id)
    expect(response.body).to include('data-full-song="true"', "rooms_form[listen_seconds]")
    post rooms_path, params: { rooms_form: { playlist_id: playlist.id, listen_seconds: 0 }, tv: "1" }
    room = Room.find_by!(playlist: playlist)
    expect(room.listen_seconds).to eq(0)
    get room_random_track_path(room)
    expect(response.parsed_body["listen_seconds"]).to eq(66)
    expect(response.parsed_body["mixer"]).to be(true)
    expect(response.parsed_body["layers"].pluck("part")).to match_array(%w[kick drums backing_vocals vocals])
    layer = response.parsed_body["layers"].first.fetch("url")
    get layer
    expect_play_time(66)
    room.update!(listen_seconds: 30)
    get layer
    expect_play_time(30)
    sign_out admin
    get layer
    expect(response).to have_http_status(:forbidden)
    sign_in admin
  end

  def expect_play_time(seconds)
    expect(response.media_type).to eq("audio/mpeg")
    path = File.join(@dir, "game.mp3")
    File.binwrite(path, response.body)
    expect(SongServer::Audio.levels(path).size).to be_within(1).of(seconds)
  end

  it "reuses a matching audphyo package by Spotify link alone" do
    dir = File.join(@dir, "pkg")
    Dir.mkdir(dir)
    stems = %w[drums vocals guitar]
    stems.each do |name|
      sound = name == "guitar" ? "anullsrc=channel_layout=stereo:sample_rate=44100:duration=66" : "sine=frequency=300:duration=66"
      SongServer::Audio.run("-f", "lavfi", "-i", sound, File.join(dir, "#{name}.flac"))
    end
    File.write(File.join(dir, "manifest.json"), {
      version: 1, title: "Artist - Recording", sample_rate: 44_100, duration_s: 66,
      separator: "local", stems: stems.index_with { |name| { file: "#{name}.flac" } }
    }.to_json)
    expect(client).not_to receive(:start_split)
    expect(client).not_to receive(:stop_if_idle)
    perform_enqueued_jobs(only: SongServerJob) { upload }
    playlist = admin.playlists.sole
    expect(playlist).to have_attributes(import_status: "completed", name: "Rehearsals", song_server_error: nil)
    track = playlist.tracks.sole
    expect(track).to have_attributes(stems_status: "ready", position: 2, title: "Recording")
    expect(track.stems.pluck(:name)).to match_array(stems)
    # The guitar is silent: kept for download, but never offered on a card.
    expect(track.round_parts).to eq("drums" => %w[drums], "vocals" => %w[vocals])

    expect(track.album_cover_url).to eq("https://covers.example/1.jpg")

    # The next playlist with this song shares its files, and still has them when the first playlist is gone.
    allow(SongServer::Library).to receive(:root).and_return(Pathname.new(@dir).join("empty"))
    perform_enqueued_jobs(only: SongServerJob) { upload }
    copy = admin.playlists.where.not(id: playlist.id).sole.tracks.sole
    expect(copy).to have_attributes(stems_status: "ready", album_cover_url: track.album_cover_url, clip_start_seconds: track.clip_start_seconds)
    expect(copy.token).not_to eq(track.token)
    expect(copy.stems.map { |s| s.audio.blob }).to match_array(track.stems.map { |s| s.audio.blob })
    copy.playlist.destroy!
    perform_enqueued_jobs(only: ActiveStorage::PurgeJob)
    expect(track.reload.full_song.download).to be_present

    # A playlist seeded directly from local packages has no Spotify URL.
    playlist.update!(spotify_url: nil)
    room = create(:room, playlist: playlist, host: admin, listen_seconds: 30)
    get room_random_track_path(room)
    expect(response.parsed_body).to include("mixer" => true, "listen_seconds" => 30)
    expect(response.parsed_body.fetch("layers").pluck("part")).to match_array(%w[drums vocals])
  end

  describe "pages" do
    let(:link) { "https://open.spotify.com/playlist/#{'b' * 22}" }

    def full_playlist(**attributes)
      create(:playlist, user: admin, full_song_import: true, spotify_url: link, import_status: "completed", **attributes)
    end

    it "lists the songs left out and offers to add them" do
      playlist = full_playlist(import_error: "Nobody – Lost (No matching recording)\nSomeone – Gone")
      create(:track, playlist: playlist)
      get playlist_path(playlist)
      page = response.parsed_body
      expect(page.css(".left-out > li").map(&:text)).to eq(["Nobody – Lost", "Someone – Gone"])
      get page.at_css(".work a.btn")["href"]
      expect(response.parsed_body.at_css("#playlists_form_playlist_url")["value"]).to eq(link)
    end

    it "says so when nothing in the playlist matched, and shows other failures as they are" do
      get playlist_path(full_playlist(import_status: "failed", import_total: 1, import_error: "Nobody – Lost"))
      expect(response.body).to include(I18n.t("song_server.left_out.none"), "Nobody – Lost")
      get playlist_path(full_playlist(import_status: "failed", import_error: "Cannot read this Spotify playlist"))
      expect(response.body).to include("Cannot read this Spotify playlist")
      expect(response.body).not_to include(I18n.t("song_server.left_out.none"))
    end

    it "explains a missing GPU once, in plain words" do
      raw = "could not start or reach the GPU: colab new failed: Service Unavailable"
      playlist = full_playlist(song_server_error: "Stopped after 3 failures in a row. #{raw}")
      2.times { create(:track, playlist: playlist, stems_status: "failed", stems_error: raw) }
      get playlist_path(playlist)
      expect(response.body.scan(I18n.t("song_server.problems.no_gpu")).size).to eq(1)
      expect(response.body).not_to include("colab new")
    end

    it "keeps the listening time chosen on the playlist page" do
      playlist = full_playlist
      create(:track, playlist: playlist)
      get new_room_path(playlist_id: playlist.id, listen_seconds: 90)
      expect(response.parsed_body.at_css(".times-input[checked]")["value"]).to eq("90")
      get new_room_path(playlist_id: playlist.id, listen_seconds: 7)
      expect(response.parsed_body.at_css(".times-input[checked]")["value"]).to eq("30")
    end
  end
end
