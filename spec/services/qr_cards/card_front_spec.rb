# frozen_string_literal: true

require "rails_helper"
require "prawn"

RSpec.describe QrCards::CardFront do
  let(:track) { build(:track, title: "Paper Boats", artist_name: "The Harbour", release_year: 1994) }
  let(:pdf) { Prawn::Document.new }
  let(:marker) { Rails.root.join("vendor/assets/aruco/3.png").to_s }

  def words_on(kind, marker_path)
    words = []
    allow(pdf).to receive(:text_box) { |text, *| words << text }
    allow(pdf).to receive(:image)
    described_class.new(pdf, kind).draw(0, 300, track: track, number: 4, marker_path: marker_path)
    words
  end

  it "says nothing about the song on a card with a marker" do
    expect(words_on("marker", marker)).to contain_exactly("Scan deck to identify", "#4")
    expect(pdf).to have_received(:image).with(marker, hash_including(width: 150))
  end

  it "prints the song on an info card, and when there is no marker left" do
    expect(words_on("info", marker)).to include("THE HARBOUR", "Paper Boats", "1994")
    expect(words_on("marker", nil)).to include("Paper Boats")
  end
end
