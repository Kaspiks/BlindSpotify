# frozen_string_literal: true

require "rails_helper"

RSpec.describe SongServer::Audio do
  around { |example| Dir.mktmpdir { |dir| @dir = dir; example.run } }

  # A tone that is only heard between two seconds of the file.
  def tone(name, from: 0, to: 40, seconds: 40)
    path = File.join(@dir, "#{name}.flac")
    described_class.run("-f", "lavfi", "-i", "sine=frequency=300:duration=#{seconds}", "-af",
                        "volume=volume=0:enable='not(between(t,#{from},#{to}))'", "-ac", 2, "-ar", 44_100, path)
    path
  end

  it "finds where the best stretch starts, the earliest one when they are equal" do
    expect(described_class.best_start([0, 0, 5, 5, 0], 2)).to eq(2)
    expect(described_class.best_start([1, 1, 1, 1], 2)).to eq(0)
    expect(described_class.best_start([1, 1], 30)).to eq(0)
  end

  it "groups stems into layers of equal length, cut where most of them play" do
    stems = { "kick" => tone("kick"), "snare" => tone("snare"), "vocals" => tone("vocals", from: 10) }
    layers = described_class.layers(stems, dir: @dir)

    expect(layers.keys).to eq(%w[drums vocals])
    levels = layers.transform_values { |path| described_class.levels(path) }
    expect(levels["drums"].size).to be_within(1).of(30)
    expect(levels["vocals"].size).to eq(levels["drums"].size)
    # Seconds 0–10 have no vocals, so the clip starts at 10.
    expect(levels["vocals"].first).to be > described_class::AUDIBLE_DB
  end

  it "joins an almost silent stem to another layer" do
    stems = { "drums" => tone("drums"), "vocals" => tone("vocals"), "guitar" => tone("guitar", from: 20, to: 21) }
    expect(described_class.layers(stems, dir: @dir).keys).to eq(%w[drums vocals])
  end

  it "says so when a song has only one audible stem" do
    stems = { "vocals" => tone("vocals"), "drums" => tone("drums", from: 50) }
    expect { described_class.layers(stems, dir: @dir) }.to raise_error(described_class::Error, /separate instruments/)
  end

  it "leaves out stems that are never heard" do
    stems = { "drums" => tone("drums"), "piano" => tone("piano", from: 50), "guitar" => tone("guitar", from: 20, to: 22) }
    expect(described_class.heard(stems).keys).to eq(%w[drums guitar])
  end

  it "hears a hi-hat that is only high sounds" do
    path = File.join(@dir, "hats.flac")
    described_class.run("-f", "lavfi", "-i", "sine=frequency=9000:duration=3", "-ac", 2, "-ar", 44_100, path)
    expect(described_class.heard("hats" => path).keys).to eq(%w[hats])
  end

  it "produces the same full-length game files as sequential encoding" do
    inputs = { "drums" => tone("drums", seconds: 4), "vocals" => tone("vocals", from: 2, seconds: 4) }
    results = described_class.full_parts(inputs, dir: @dir)
    inputs.each_with_index do |(name, source), i|
      reference = File.join(@dir, "reference.mp3")
      described_class.run("-i", source, "-map_metadata", "-1", *described_class.mp3("128k"), reference)
      expect(results[i].basename.to_s).to eq("part-#{name}.mp3")
      expect(results[i].binread).to eq(File.binread(reference))
    end
  end
end
