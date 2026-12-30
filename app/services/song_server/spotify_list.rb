# frozen_string_literal: true

module SongServer
  # The same public playlist metadata that audphyo reads from Spotify's embed.
  # Only keep the fields used for matching, never Spotify's audio or preview URLs.
  class SpotifyList < ApplicationService
    def initialize(url)
      @url = Playlist.extract_spotify_url(url)
    end

    def call
      raise Client::Error, "Enter a public Spotify playlist or album link" unless @url

      uri = URI(@url.sub("spotify.com/", "spotify.com/embed/"))
      response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 10, read_timeout: 25) do |http|
        http.get(uri.request_uri, "User-Agent" => "Mozilla/5.0")
      end
      raise Client::Unavailable, "Spotify is temporarily unavailable" if response.code.to_i >= 500

      data = Nokogiri::HTML(response.body, nil, "UTF-8").at_css("script#__NEXT_DATA__")
      entity = JSON.parse(data&.text.to_s).dig("props", "pageProps", "state", "data", "entity")
      songs = Array(entity&.fetch("trackList", nil)).first(100).filter_map do |item|
        next if item["title"].blank? || item["subtitle"].blank?

        { "title" => item["title"].strip, "artist" => item["subtitle"].tr("\u00a0", " ").strip,
          "duration" => (item["duration"].to_i / 1000.0).round }
      end
      raise Client::Error, "Spotify returned no songs. Check that the playlist is public." if songs.empty?

      [entity["name"].presence || entity["title"], songs]
    rescue JSON::ParserError, TypeError
      raise Client::Error, "Cannot read this Spotify playlist. Check that it is public."
    rescue *Client::NETWORK_ERRORS
      raise Client::Unavailable, "Spotify did not answer"
    end
  end
end
