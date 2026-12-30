# frozen_string_literal: true

module Playlists
  # The songs of a playlist with their years as JSON: copied into ChatGPT or another AI to be filled in and checked, and
  # read again from its answer. A song without a year is in the list with an empty one.
  class YearList
    FIRST = 1900
    Answer = Struct.new(:years, :problem, keyword_init: true)

    def self.year?(value)
      value.to_s.match?(/\A\d{4}\z/) && value.to_i.between?(FIRST, Date.current.year)
    end

    def initialize(tracks)
      @tracks = tracks.to_a
    end

    def to_prompt
      <<~TEXT.strip
        Check the years of these songs. "year" is the year a song first came out, not the year of a remaster, a compilation or a re-release.
        Fill in every empty "year" and correct the wrong ones. If you are not sure about a song, leave its "year" as it is.
        Answer only with the same JSON list. Do not change "id", "song" or "artist".

        #{JSON.pretty_generate(@tracks.map { |track| { id: track.id, song: track.title, artist: track.artist_name, year: track.release_year || "" } })}
      TEXT
    end

    # The years in an answer, by the id of the track. Empty years and songs that are not in the playlist are left out.
    def read(text)
      rows = rows_in(text.to_s)
      return Answer.new(years: {}, problem: :unreadable) if rows.nil?

      years = rows.each_with_object({}) do |row, found|
        year = row["year"].to_s.strip
        track = track_of(row) if self.class.year?(year)
        found[track.id] = year.to_i if track
      end
      Answer.new(years: years, problem: (:nothing_found if years.empty?))
    end

    private

    # An AI likes to put words or a code block around the list, or the list into an object.
    def rows_in(text)
      from, to = text.index("["), text.rindex("]")
      return unless from && to && to > from

      rows = JSON.parse(text[from..to])
      rows.select { |row| row.is_a?(Hash) } if rows.is_a?(Array)
    rescue JSON::ParserError
      nil
    end

    # The id counts only when the title fits too, so an answer about another playlist changes nothing.
    def track_of(row)
      title = plain(row["song"] || row["title"])
      same = @tracks.select { |track| plain(track.title) == title }
      by_id = same.find { |track| track.id.to_s == row["id"].to_s }
      return by_id if by_id

      same = same.select { |track| plain(track.artist_name) == plain(row["artist"]) } if row["artist"].present?
      same.first if same.one?
    end

    def plain(words)
      words.to_s.squish.downcase
    end
  end
end
