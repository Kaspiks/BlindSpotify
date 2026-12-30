# frozen_string_literal: true

require "rails_helper"

# The steps are run against a stand-in for the relay that keeps its answers in memory.
RSpec.describe "Song server steps" do
  let(:user) { create(:user, :admin) }
  let(:playlist) do
    create(:playlist, user: user, name: I18n.t("forms.playlists.importing_name"),
                      spotify_url: "https://open.spotify.com/playlist/#{'a' * 22}", stems_enabled: true)
  end
  let(:client) { instance_double(SongServer::Client, delete: nil, stop_if_idle: "stopped") }

  def song(number, status: "done", **extra)
    { "n" => number, "title" => "Song #{number}", "artist" => "Artist", "artists" => ["Artist"], "duration" => 200,
      "status" => status, "file" => format("%03d.mp3", number) }.merge(extra.stringify_keys)
  end

  before do
    allow(SongServer::SongDetailsService).to receive(:call).and_return({})
    allow(client).to receive(:download) { |_, _, to:| File.binwrite(to, "sound") && to }
    %i[excerpt clip flac].each { |cut| allow(SongServer::Audio).to receive(cut) { |_, to:| File.binwrite(to, "cut") } }
    allow(SongServer::Audio).to receive(:layers) do |_, dir:|
      %w[drums vocals].to_h { |name| [name, File.join(dir, "#{name}.mp3").tap { |path| File.binwrite(path, name) }] }
    end
  end

  describe SongServer::ImportStep do
    def step = described_class.call(playlist, client: client)

    it "stores songs as they finish and lists the ones that could not be found" do
      allow(client).to receive(:start_import).and_return("job1")
      allow(client).to receive(:job).and_return(
        { "status" => "running", "playlist" => "Party", "tracks" => [song(0, title: "Africa - 2019 Remaster"), song(1, status: "downloading")] },
        { "status" => "running", "playlist" => "Party", "tracks" => [song(0, title: "Africa - 2019 Remaster"), song(1, status: "downloading")] },
        { "status" => "done", "playlist" => "Party", "tracks" => [song(0, title: "Africa - 2019 Remaster"), song(1, status: "error")] }
      )

      expect(Array.new(5) { step }).to eq(%i[wait again wait again done])
      expect(playlist.reload).to have_attributes(name: "Party", import_status: "completed", import_total: 2)
      expect(playlist.import_error).to include("Artist – Song 1")

      track = playlist.tracks.sole
      expect(track).to have_attributes(title: "Africa", deezer_id: nil, stems_status: "waiting", position: 1)
      expect(track.fresh_preview_url).to eq("/q/#{track.token}/preview_stream")
      expect(track.clip).to be_attached
    end

    it "keeps songs from an earlier import" do
      playlist.update!(song_server_import: "job1", import_status: "importing")
      create(:track, playlist: playlist, title: "Song 0", artist_name: "Artist")
      allow(client).to receive(:job).and_return({ "status" => "done", "playlist" => "P", "tracks" => [song(0)] })
      expect { step }.not_to change(Track, :count)
      expect(client).not_to have_received(:download)
    end
  end

  describe SongServer::SplitStep do
    def step = described_class.call(playlist, client: client)

    def waiting_track(number)
      create(:track, playlist: playlist, title: "Song #{number}", position: number, stems_status: "waiting").tap do |track|
        track.excerpt.attach(io: StringIO.new("x"), filename: "excerpt.mp3")
      end
    end

    it "keeps two songs on the go and stores the layers" do
      tracks = Array.new(3) { |i| waiting_track(i) }
      allow(client).to receive(:start_split).and_return("a", "b", "c")
      expect(step.next_step).to eq(:wait)
      expect(tracks.map { |t| t.reload.stems_status }).to eq(%w[splitting splitting waiting])

      allow(client).to receive(:job) { |id| id == "a" ? { "status" => "done", "stems" => %w[kick vocals] } : { "status" => "running" } }
      expect(step.succeeded).to eq(1)
      expect(tracks.map { |t| t.reload.stems_status }).to eq(%w[ready splitting splitting])
      expect(tracks.first.layer_names).to eq(%w[drums vocals])
      expect(client).not_to have_received(:stop_if_idle)

      allow(client).to receive(:job).and_return({ "status" => "done", "stems" => %w[kick vocals] })
      expect(step.next_step).to eq(:done)
      expect(client).to have_received(:stop_if_idle).once
    end

    it "frees the GPU before the slow download once every stem is in Drive" do
      waiting_track(1).update!(stems_status: "splitting", stems_job: "a")
      allow(client).to receive(:job).and_return({ "status" => "done", "stems" => %w[kick vocals], "drive_files" => { "kick" => "1", "vocals" => "2" } })
      allow(client).to receive(:download) { |_, _, to:, drive_id:| File.binwrite(to, drive_id) && to }
      expect(step).to have_attributes(next_step: :done, succeeded: 1)
      expect(client).to have_received(:stop_if_idle).once.ordered
      expect(client).to have_received(:download).twice.ordered
    end

    it "hands over the next song before it stores a finished one" do
      waiting_track(1).update!(stems_status: "splitting", stems_job: "a")
      waiting_track(2)
      allow(client).to receive(:job).and_return({ "status" => "done", "stems" => %w[kick vocals] })
      allow(client).to receive(:start_split).and_return("b")
      step
      expect(client).to have_received(:start_split).ordered
      expect(client).to have_received(:download).twice.ordered
    end

    it "keeps songs waiting when no GPU could be started, and takes back the queued ones" do
      tracks = Array.new(2) { |i| waiting_track(i) }
      tracks.each { |t| t.update!(stems_status: "splitting", stems_job: "job#{t.position}") }
      allow(client).to receive(:job) do |id|
        id == "job0" ? { "status" => "error", "error" => "could not start or reach the GPU: colab new failed: Service Unavailable" } : { "status" => "queued", "relay" => "starting" }
      end
      expect(step).to have_attributes(failed: 2, reason: a_string_including("Service Unavailable"))
      expect(tracks.map { |t| t.reload.stems_status }).to eq(%w[waiting waiting])
      expect(client).to have_received(:delete).with("job1")
    end

    it "hands a song over again when the relay forgot it, and counts that as a failure" do
      track = waiting_track(1)
      track.update!(stems_status: "splitting", stems_job: "old")
      allow(client).to receive(:job).and_raise(SongServer::Client::NotFound)
      allow(client).to receive(:start_split).and_return("new")
      expect(step.failed).to eq(1)
      expect(track.reload.stems_job).to eq("new")
    end
  end

  describe SongServerJob do
    include ActiveJob::TestHelper

    before do
      allow(SongServer::Client).to receive(:new).and_return(client)
      playlist.update!(import_status: "completed", song_server_run: "run")
    end

    it "stops after three failures in a row instead of paying for the whole playlist" do
      6.times { |i| create(:track, playlist: playlist, stems_status: "waiting", position: i).excerpt.attach(io: StringIO.new("x"), filename: "e.mp3") }
      allow(client).to receive(:start_split).and_return("job")
      allow(client).to receive(:job).and_return({ "status" => "error", "error" => "no GPU left" })

      perform_enqueued_jobs { described_class.perform_later(playlist.id, "run") }
      expect(playlist.reload).to have_attributes(song_server_run: nil, song_server_error: a_string_including("no GPU left"))
      expect(playlist.tracks.where(stems_status: "failed").count).to be_between(3, 4)
      expect(client).to have_received(:stop_if_idle).once
    end

    it "gives up after two failed GPU starts, in plain words" do
      4.times { |i| create(:track, playlist: playlist, stems_status: "waiting", position: i).excerpt.attach(io: StringIO.new("x"), filename: "e.mp3") }
      allow(client).to receive(:start_split).and_return("job")
      allow(client).to receive(:job).and_return({ "status" => "error", "error" => "could not start or reach the GPU: colab new failed: Service Unavailable" })
      perform_enqueued_jobs { described_class.perform_later(playlist.id, "run") }
      expect(playlist.reload).to have_attributes(song_server_run: nil, song_server_error: I18n.t("song_server.problems.no_gpu"))
      expect(playlist.tracks.pluck(:stems_status).uniq).to eq(["waiting"])
    end

    it "switches the GPU off when somebody stops the splitting or deletes the playlist" do
      allow(SongServer::Client).to receive(:configured?).and_return(true)
      create(:track, playlist: playlist, stems_status: "splitting", stems_job: "gpu1")
      perform_enqueued_jobs(only: SongServerReleaseJob) { playlist.stop_splitting! }
      expect(client).to have_received(:delete).with("gpu1").ordered
      expect(client).to have_received(:stop_if_idle).ordered
      playlist.tracks.first.update!(stems_status: "splitting", stems_job: "gpu2")
      perform_enqueued_jobs(only: SongServerReleaseJob) { Playlist.find(playlist.id).destroy! }
      expect(client).to have_received(:delete).with("gpu2")
    end

    it "does nothing once another run has taken over" do
      allow(SongServer::SplitStep).to receive(:call)
      described_class.perform_now(playlist.id, "older")
      expect(SongServer::SplitStep).not_to have_received(:call)
    end

    it "tries again when the server does not answer, and gives up after a while" do
      allow(SongServer::SplitStep).to receive(:call).and_raise(SongServer::Client::Unavailable, "no answer")
      expect { described_class.perform_now(playlist.id, "run") }.to have_enqueued_job(described_class).with(playlist.id, "run", 1, 0)
      described_class.perform_now(playlist.id, "run", described_class::MAX_MISSES - 1)
      expect(playlist.reload).to have_attributes(song_server_run: nil, song_server_error: "no answer")
    end
  end
end
