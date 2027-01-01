# frozen_string_literal: true

require "rails_helper"
require "rake"

RSpec.describe "songs:silent_parts" do
  let(:track) { create(:track) }

  before do
    Rails.application.load_tasks unless Rake::Task.task_defined?("songs:silent_parts")
    Rake::Task["songs:silent_parts"].reenable
    Dir.mktmpdir do |dir|
      { "drums" => "sine=frequency=300:duration=3", "piano" => "anullsrc=duration=3" }.each do |name, sound|
        path = File.join(dir, "part-#{name}.mp3")
        SongServer::Audio.run("-f", "lavfi", "-i", sound, *SongServer::Audio.mp3("128k"), path)
        track.full_layers.attach(io: StringIO.new(File.binread(path)), filename: "part-#{name}.mp3", content_type: "audio/mpeg")
      end
    end
  end

  def parts = track.reload.full_layers.map { |file| file.filename.base }

  it "removes only the silent parts, and keeps a file that another song shares" do
    other = create(:track, full_layers: track.full_layers.map(&:blob))
    expect { Rake::Task["songs:silent_parts"].invoke }.to output(/piano/).to_stdout
    expect(parts).to eq(%w[part-drums])
    expect(other.reload.full_layers.map { |file| file.filename.base }).to eq(%w[part-drums])
    expect(other.full_layers.first.download).to be_present
  end

  it "changes nothing with LIST" do
    stub_const("ENV", ENV.to_h.merge("LIST" => "1"))
    expect { Rake::Task["songs:silent_parts"].invoke }.to output(/piano/).to_stdout
    expect(parts).to eq(%w[part-drums part-piano])
  end
end
