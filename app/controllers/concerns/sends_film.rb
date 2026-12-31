# frozen_string_literal: true

# Sends a film that is not public.
module SendsFilm
  private

  def send_film(path)
    return head :not_found unless path.exist?

    # Rack::Files answers the pieces browsers ask for when somebody jumps ahead.
    status, headers, body = Rack::Files.new(nil).serving(request, path.to_s)
    response.headers.merge!(headers.except("last-modified").merge("cache-control" => "private, no-store", "content-type" => "video/mp4"))
    self.status = status
    self.response_body = body
  end
end
