# frozen_string_literal: true

require "rails_helper"

RSpec.describe SongGuess do
  it "knows a title in spite of small mistakes and additions" do
    [["Billie Jean", "bilie jean"], ["Billie Jean", "it was billie jean"], ["Bohemian Rhapsody - Remastered 2011", "bohemian rhapsody"],
     ["Déjà Vu (feat. JAY-Z)", "deja vu"], ["Don't Stop Me Now", "dont stop me now"], ["Invisible", "invisable"], ["Mīlestība", "milestiba"]].each do |title, guess|
      expect(described_class.title?(guess, title)).to be(true), "#{guess} for #{title}"
    end
  end

  it "does not take another title" do
    [["Invisible", "invincible"], ["The Wall", "the"], ["Yesterday", ""], ["Yesterday", "   "], ["Hey Jude", "hey ya"], ["One", "two"], ["Hello", "help"]].each do |title, guess|
      expect(described_class.title?(guess, title)).to be(false), "#{guess} for #{title}"
    end
  end

  it "takes any one of the artists" do
    [["P!nk", "pink"], ["AC/DC", "acdc"], ["The Beatles", "beatles"], ["Simon & Garfunkel", "garfunkel"], ["Rihanna, Drake", "drake"], ["Ke$ha", "kesha"]].each do |artist, guess|
      expect(described_class.artist?(guess, artist)).to be(true), "#{guess} for #{artist}"
    end
    expect(described_class.artist?("the", "The Beatles")).to be(false)
  end
end
