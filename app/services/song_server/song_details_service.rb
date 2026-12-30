# frozen_string_literal: true

module SongServer
  # Spotify's public page only gives title, artist and length. Deezer adds the cover, album and ISRC (for the year).
  class SongDetailsService < ApplicationService
    MAX_LENGTH_DIFFERENCE = 15

    # "Africa - 2019 Remaster" → "Africa"; "Song (feat. X)" stays.
    def self.clean_title(title)
      title.sub(/\s+-\s+[^-]*\b(remaster(ed)?|version|edit|mix|mono|stereo|live|single|soundtrack)\b.*\z/i, "").strip.presence || title
    end

    def initialize(title:, artist:, duration:, client: Deezer::Client.new)
      @title = title
      @artist = artist
      @duration = duration
      @client = client
    end

    def call
      match = @client.search_tracks("#{@artist} #{@title}").find { |track| same_artist?(track) && same_length?(track) }
      return {} unless match

      {
        deezer_id: match["id"].to_s,
        deezer_album_id: match.dig("album", "id")&.to_s,
        album_name: match.dig("album", "title"),
        album_cover_url: match.dig("album", "cover_medium"),
        isrc: @client.track(match["id"])["isrc"]
      }
    rescue StandardError => e
      Rails.logger.warn "[SongServer] no details for #{@artist} - #{@title}: #{e.message}"
      {}
    end

    private

    def same_artist?(track)
      theirs, ours = [track.dig("artist", "name"), @artist].map { |name| ActiveSupport::Inflector.transliterate(name.to_s).downcase.gsub(/[^a-z0-9]/, "") }
      # Names in other alphabets are left with nothing to compare; the length still has to match.
      theirs.empty? || ours.empty? || theirs.include?(ours) || ours.include?(theirs)
    end

    def same_length?(track)
      @duration.blank? || track["duration"].blank? || (track["duration"].to_i - @duration).abs <= MAX_LENGTH_DIFFERENCE
    end
  end
end
