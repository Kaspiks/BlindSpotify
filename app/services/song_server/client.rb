# frozen_string_literal: true

require "net/http"
require "json"

module SongServer
  # Talks to the audphyo relay: it turns a Spotify playlist into MP3s and splits songs into stems on a Colab GPU.
  class Client
    class Error < StandardError; end
    # The relay no longer knows the job or file, for example because it restarted.
    class NotFound < Error; end
    # No usable answer right now; the same call may work in a moment.
    class Unavailable < Error; end

    NETWORK_ERRORS = [
      SocketError, SystemCallError, IOError, OpenSSL::SSL::SSLError, Net::OpenTimeout, Net::ReadTimeout,
      Net::WriteTimeout, Net::HTTPBadResponse
    ].freeze

    def self.configured?
      ENV["SONG_SERVER_URL"].present? && ENV["SONG_SERVER_TOKEN"].present?
    end

    def initialize(url: ENV["SONG_SERVER_URL"], token: ENV["SONG_SERVER_TOKEN"])
      raise Error, "The song server is not set up" if url.blank? || token.blank?

      @base = url.chomp("/")
      @token = token
    end

    def start_import(spotify_url, library_owner: nil)
      payload = { url: spotify_url }
      if library_owner
        # Older relays ignore unknown fields. Only use a server that understands this source.
        return unless library_import?

        payload.merge!(library_owner: library_owner, limit: 100)
      end

      request = Net::HTTP::Post.new(uri("/import"))
      request.body = payload.to_json
      request["Content-Type"] = "application/json"
      job = json(request).fetch("job")
      raise Error, "Invalid import job" unless job.to_s.match?(/\A[0-9a-f]{32}\z/)

      job
    end

    def start_split(flac_path, title:)
      File.open(flac_path, "rb") do |file|
        request = Net::HTTP::Post.new(uri("/separate?async=1"))
        request.body_stream = file
        request.content_length = file.size
        request["Content-Type"] = "audio/flac"
        request["X-Audphyo-Title"] = ERB::Util.url_encode(title)
        json(request).fetch("job")
      end
    end

    def job(id)
      json(Net::HTTP::Get.new(uri("/jobs/#{id}")))
    end

    def download(job_id, filename, to:, drive_id: nil)
      return to if drive_id && download_drive(drive_id, to)

      send_request(Net::HTTP::Get.new(uri("/jobs/#{job_id}/#{filename}"))) do |response|
        stream(response, to)
      end
      to
    end

    # Older relays have only the idle timer. A missing endpoint or an
    # interrupted stop request must never cause another paid separation.
    def stop_if_idle
      json(Net::HTTP::Post.new(uri("/runtime/stop-if-idle"))).fetch("runtime")
    rescue Error, KeyError => e
      Rails.logger.warn "[SongServer] Could not confirm Colab shutdown. Relay idle timer still applies (#{e.class})."
      nil
    end

    # Frees the space on the server. Not worth failing over: the relay also cleans up by itself.
    def delete(id)
      json(Net::HTTP::Delete.new(uri("/jobs/#{id}")))
    rescue Error => e
      Rails.logger.info "[SongServer] could not delete job #{id}: #{e.message}"
    end

    private

    def library_import?
      json(Net::HTTP::Get.new(uri("/health")))["library_import"] == true
    rescue Error
      # Locally available recordings and stem packages still work without the relay.
      false
    end

    def uri(path) = URI("#{@base}#{path}")

    def json(request)
      body = nil
      send_request(request) { |response| body = response.read_body }
      JSON.parse(body)
    rescue JSON::ParserError
      raise Unavailable, "The song server sent an unreadable answer"
    end

    # The relay can have Colab put stems in its shared Drive folder. Never send
    # the relay token there. Fall back per stem if Drive serves a page or fails.
    def download_drive(id, path)
      return false unless id.is_a?(String) && id.match?(/\A[a-zA-Z0-9_-]+\z/)

      url = URI("https://drive.usercontent.google.com/download?id=#{id}&export=download&confirm=t")
      send_request(Net::HTTP::Get.new(url), authenticated: false) { |response| stream(response, path) }
      File.binread(path, 4) == "fLaC"
    rescue Error
      false
    end

    def stream(response, path)
      File.open(path, "wb") { |file| response.read_body { |chunk| file.write(chunk) } }
      if response.content_length && File.size(path) != response.content_length
        raise Unavailable, "The song server sent an incomplete file"
      end
    end

    def send_request(request, authenticated: true)
      request["Authorization"] = "Bearer #{@token}" if authenticated
      target = request.uri
      Net::HTTP.start(target.host, target.port, use_ssl: target.scheme == "https",
                      open_timeout: 15, read_timeout: 120, write_timeout: 120) do |http|
        http.request(request) do |response|
          check!(response)
          yield response
        end
      end
    rescue *NETWORK_ERRORS => e
      raise Unavailable, "The song server did not answer (#{e.class.name.demodulize})"
    end

    def check!(response)
      code = response.code.to_i
      return if code.between?(200, 299)

      detail = begin
        JSON.parse(response.read_body)["error"]
      rescue JSON::ParserError, TypeError
        nil
      end
      raise NotFound, detail || "Not found" if code == 404
      raise Error, "The song server refused the token. Check SONG_SERVER_TOKEN." if code == 401
      raise Unavailable, detail || "The song server answered HTTP #{code}" if code >= 500 && code != 501

      raise Error, detail || "The song server answered HTTP #{code}"
    end
  end
end
