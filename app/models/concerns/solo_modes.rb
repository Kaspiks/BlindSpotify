# frozen_string_literal: true

# The three ways to play alone. The same rules as in a room (app/javascript/live_room/tv/table.ts), without opponents and
# tokens: a right answer wins the song as a card, and enough cards win the game.
module SoloModes
  extend ActiveSupport::Concern

  MODES = %w[classic timeline year].freeze
  TARGETS = [5, 7, 10].freeze
  # Further off than this wins no card.
  YEAR_REACH = 5
  FIRST_YEAR = 1900
  # A timeline starts with one card, so it needs another song to place.
  SONGS_NEEDED = { "classic" => 1, "timeline" => 2, "year" => 1 }.freeze

  included do
    validates :mode, inclusion: { in: MODES }
    validates :target, inclusion: { in: TARGETS }
  end

  def card_mode? = mode != "classic"

  # The songs won so far, oldest first.
  def card_tracks
    @card_tracks = nil if @card_tracks_of != cards
    @card_tracks_of = cards.dup
    @card_tracks ||= playlist.tracks.where(id: cards).sort_by { |track| [track.release_year.to_i, cards.index(track.id)] }
  end

  # A short playlist cannot give more cards than it has songs.
  def cards_to_win = [target, track_order.size + (mode == "timeline" ? 1 : 0)].min

  def won? = card_mode? && cards.size >= cards_to_win

  def open? = round.present?

  # Opens the blind on the current song. Only the first answer counts.
  def answer!(guess: nil, slot: nil, year: nil)
    with_lock do
      track = current_track
      next if track.nil? || open? || finished?

      result = send("judge_#{mode}", track, guess: guess, slot: slot, year: year)
      cards << track.id if card_mode? && result["right"]
      self.named_right += 1 if mode == "classic" && result["right"]
      self.tracks_revealed += 1
      update!(round: result)
    end
  end

  # Where a song of this year belongs, as the years around it.
  def years_around(year, among: card_tracks)
    years = among.map(&:release_year)
    [years.select { |one| one <= year }.last, years.find { |one| one > year }]
  end

  private

  def judge_classic(track, guess:, **)
    guess = guess.to_s.strip.first(120)
    title, artist = SongGuess.title?(guess, track.title), SongGuess.artist?(guess, track.artist_name)
    { "guess" => guess, "title" => title, "artist" => artist, "right" => title || artist }
  end

  # `slot` 0 is before the first card. Songs of the same year may stand in either order.
  def judge_timeline(track, slot:, **)
    place = Integer(slot.to_s, 10, exception: false)
    years = card_tracks.map(&:release_year)
    right = place&.between?(0, years.size) &&
      (place.zero? || years[place - 1] <= track.release_year) && (place == years.size || track.release_year <= years[place])
    { "slot" => place, "around" => years_around(track.release_year), "right" => right || false }
  end

  def judge_year(track, year:, **)
    said = Integer(year.to_s, 10, exception: false)
    off = (said - track.release_year).abs if said
    { "year" => said, "off" => off, "right" => off.present? && off <= YEAR_REACH }
  end

  # The card modes are about the year, so songs without one are left out.
  def deal_songs
    songs = card_mode? ? playlist.tracks.where.not(release_year: nil) : playlist.tracks
    self.track_order = songs.pluck(:id).shuffle
    self.cards = [track_order.shift] if mode == "timeline" && track_order.any?
  end
end
