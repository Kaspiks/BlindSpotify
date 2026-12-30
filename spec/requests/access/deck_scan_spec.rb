# frozen_string_literal: true

require "rails_helper"

# A photo of the cards on the table: which songs are they?
RSpec.describe "Scanning cards by their markers", type: :request do
  let(:playlist) { create(:playlist, shared: true) }
  let(:songs) { [1, 3, 4].map { |n| create(:track, playlist: playlist, position: n, title: "Song #{n}", deezer_id: "77#{n}") } }
  let(:deck) { create(:aruco_deck, playlist: playlist, shared: true, slots_count: 3).tap { |d| songs && d.assign_playlist!(playlist) } }
  let(:photo) { Rack::Test::UploadedFile.new(StringIO.new("x"), "image/png", original_filename: "p.png") }

  before do
    allow_any_instance_of(Tracks::DeckScanActionsController).to receive(:run_aruco_detection).and_return([1, 2])
    sign_in create(:user)
  end

  def scan(**params)
    post deck_scan_path(token: songs.first.token, **params), params: { image: photo }
    response.parsed_body["tracks"].map { |t| [t["position"], t["title"]] }
  end

  it "goes by the place in the playlist for playlist cards" do
    expect(scan).to eq [[3, "Song 3"]]
  end

  it "goes by the number of the card for deck cards" do
    expect(scan(deck: deck.id)).to eq [[2, "Song 3"], [3, "Song 4"]]
    get "/q/d/#{deck.id}/2"
    expect(response.body).to include("deck_scan?deck=#{deck.id}")
  end

  it "says nothing about a deck the person may not play" do
    deck.update!(shared: false)
    expect(scan(deck: deck.id)).to eq []
    expect(response).to have_http_status(:not_found)
  end

  describe "with the real reader" do
    before do
      allow_any_instance_of(Tracks::DeckScanActionsController).to receive(:run_aruco_detection).and_call_original
      skip "OpenCV is not installed" unless system("python3", "-c", "import cv2", out: File::NULL, err: File::NULL)
    end

    # The markers have no white edge of their own; on a card the paper around them is the edge.
    def on_paper(*ids)
      file = Tempfile.new(["cards", ".png"])
      script = <<~PYTHON
        import sys, cv2, numpy
        page = numpy.full((500, 500 * len(sys.argv[2:]), 3), 255, numpy.uint8)
        for i, name in enumerate(sys.argv[2:]):
            page[100:400, 500 * i + 100:500 * i + 400] = cv2.resize(cv2.imread(name), (300, 300))
        cv2.imwrite(sys.argv[1], page)
      PYTHON
      system("python3", "-c", script, file.path, *ids.map { |id| Rails.root.join("vendor/assets/aruco/#{id}.png").to_s }, exception: true)
      Rack::Test::UploadedFile.new(file.path, "image/png")
    end

    it "reads the markers in a picture" do
      post deck_scan_path(token: songs.first.token, deck: deck.id), params: { image: on_paper(0, 2) }
      expect(response.parsed_body["tracks"].map { |t| t["title"] }).to eq ["Song 1", "Song 4"]
    end

    it "says so when the picture can't be read" do
      post deck_scan_path(token: songs.first.token), params: { image: on_paper(9).tap { |p| File.binwrite(p.path, "broken") } }
      expect(response).to have_http_status(:unprocessable_entity)
      expect(response.parsed_body["error"]).to eq(I18n.t("controllers.tracks.scan_failed"))
    end
  end
end
