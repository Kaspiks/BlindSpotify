# frozen_string_literal: true

require "rails_helper"

RSpec.describe SongServer::SongDetailsService do
  let(:client) { instance_double(Deezer::Client, track: { "isrc" => "USSM18200001" }) }

  def result(id, artist, duration)
    { "id" => id, "duration" => duration, "artist" => { "name" => artist }, "album" => { "id" => 9, "title" => "IV", "cover_medium" => "cover" } }
  end

  it "takes the first result by the same artist and of the same length" do
    allow(client).to receive(:search_tracks).and_return([result(1, "Cover Band", 295), result(2, "Toto", 420), result(3, "TOTO", 296)])
    expect(described_class.call(title: "Africa", artist: "Toto", duration: 295, client: client))
      .to eq(deezer_id: "3", deezer_album_id: "9", album_name: "IV", album_cover_url: "cover", isrc: "USSM18200001")
  end

  it "goes on without details when Deezer has none or does not answer" do
    allow(client).to receive(:search_tracks).and_return([])
    expect(described_class.call(title: "Africa", artist: "Toto", duration: 295, client: client)).to eq({})
    allow(client).to receive(:search_tracks).and_raise(Deezer::Client::ApiError)
    expect(described_class.call(title: "Africa", artist: "Toto", duration: 295, client: client)).to eq({})
  end

  it "cuts release notes off titles, but not real words" do
    {
      "Africa - 2019 Remaster" => "Africa", "Heroes - Single Version; 2017 Remaster" => "Heroes",
      "Ob-La-Di, Ob-La-Da" => "Ob-La-Di, Ob-La-Da", "Live and Let Die" => "Live and Let Die",
      "Stay (feat. X)" => "Stay (feat. X)", "7 - Seconds" => "7 - Seconds"
    }.each { |from, to| expect(described_class.clean_title(from)).to eq(to) }
  end
end
