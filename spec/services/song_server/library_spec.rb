# frozen_string_literal: true

require "rails_helper"

RSpec.describe SongServer::Library do
  let(:playlist) { create(:playlist) }

  around { |example| Dir.mktmpdir { |dir| @dir = dir; example.run } }
  before { allow(described_class).to receive(:root).and_return(Pathname.new(@dir)) }

  def package(id, title, seconds)
    FileUtils.mkdir_p(File.join(@dir, id))
    File.write(File.join(@dir, id, "manifest.json"), { version: 1, title: title, duration_s: seconds, stems: {} }.to_json)
  end

  def match(artist, title, seconds)
    described_class.new(playlist).match("artist" => artist, "title" => title, "duration" => seconds)["package"]
  end

  it "finds songs whose names differ only in what does not make another recording" do
    package("dusk", "ZAYN, Sia - Dusk Till Dawn (feat. Sia) - Radio Edit", 239.2)
    package("gold", "Kiiara - “Gold (feat. Lil Wayne) [Remix]” (Official Audio) - Kiiara (192k)", 208.4)
    package("down", "The Chainsmokers - Don't Let Me Down (Lyrics) ft. Daya - Creative Chaos (192k)", 208.1)
    package("paris", "JAŸ-Z, Kanye West - Paris", 219.2)
    expect(match("ZAYN, Sia", "Dusk Till Dawn (feat. Sia)", 239)).to eq("dusk")
    expect(match("Kiiara", "Gold (Remix) [feat. Lil Wayne]", 209)).to eq("gold")
    expect(match("The Chainsmokers, Daya", "Don't Let Me Down (feat. Daya)", 208)).to eq("down")
    expect(match("JAY-Z", "Paris", 219)).to eq("paris")
  end

  it "keeps other versions apart" do
    package("sped", "Dasha - Austin (Boots Stop Workin') - Sped Up", 155.2)
    package("remix", "Dasha - Austin (Boots Stop Workin') - Distant Matter Remix", 176.7)
    expect(match("Dasha", "Austin (Boots Stop Workin')", 156)).to be_nil
    expect(match("Dasha", "Austin (Boots Stop Workin') - Distant Matter Remix", 177)).to eq("remix")
    package("dusk", "ZAYN, Sia - Dusk Till Dawn - Radio Edit", 239)
    expect(match("ZAYN", "Dusk Till Dawn", 266)).to be_nil
  end
end
