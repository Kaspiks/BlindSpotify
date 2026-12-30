# frozen_string_literal: true

require "rails_helper"

RSpec.describe SongServer::Client do
  let(:client) { described_class.new(url: "https://relay.example.test", token: "test-token") }
  let(:http) { instance_double(Net::HTTP) }
  let(:requests) { [] }

  around { |example| Dir.mktmpdir { |dir| @path = File.join(dir, "stem.flac"); example.run } }

  def responses(*bodies)
    allow(Net::HTTP).to receive(:start).and_yield(http)
    allow(http).to receive(:request) do |req, &block|
      requests << req
      data = bodies.shift
      response = instance_double(Net::HTTPOK, code: "200", content_length: data.bytesize)
      allow(response).to receive(:read_body) { |&read| read ? read.call(data) : data }
      block.call(response)
    end
  end

  it "uses the Audphyo playlist endpoint with the owner's recording library" do
    job = "a" * 32
    link = "https://open.spotify.com/playlist/#{'b' * 22}"
    responses('{"library_import":true}', { job: job, status: "queued" }.to_json)
    expect(client.start_import(link, library_owner: 17)).to eq(job)
    expect(requests.map { |r| [r.method, r.uri.path] }).to eq([["GET", "/health"], ["POST", "/import"]])
    expect(requests.last["Authorization"]).to eq("Bearer test-token")
    expect(JSON.parse(requests.last.body)).to eq("url" => link, "limit" => 100, "library_owner" => 17)
  end

  it "does not submit a library lookup to a relay that only supports URL searches" do
    responses('{"import":true}')
    expect(client.start_import("spotify:playlist:#{'b' * 22}", library_owner: 17)).to be_nil
    expect(requests.sole.uri.path).to eq("/health")
  end

  it "authenticates idle shutdown and leaves busy sessions alone" do
    responses('{"runtime":"busy"}')
    expect(client.stop_if_idle).to eq("busy")
    expect(requests.sole.method).to eq("POST")
    expect(requests.sole.uri.path).to eq("/runtime/stop-if-idle")
    expect(requests.sole["Authorization"]).to eq("Bearer test-token")
  end

  it "keeps the import successful on relays with only an idle timer" do
    allow(client).to receive(:json).and_raise(described_class::NotFound)
    expect(client.stop_if_idle).to be_nil
  end

  it "uses a Drive copy without disclosing the relay token" do
    responses("fLaCdata")
    client.download("test", "kick.flac", to: @path, drive_id: "abc_def")
    expect(requests.sole.uri.host).to eq("drive.usercontent.google.com")
    expect(requests.sole["Authorization"]).to be_nil
    expect(File.binread(@path)).to eq("fLaCdata")
  end

  it "falls back to the authenticated relay if Drive sends HTML" do
    responses("<html>login</html>", "fLaCdata")
    client.download("test", "kick.flac", to: @path, drive_id: "abc_def")
    expect(requests.last.uri.host).to eq("relay.example.test")
    expect(requests.last["Authorization"]).to eq("Bearer test-token")
    expect(File.binread(@path)).to eq("fLaCdata")
  end
end
