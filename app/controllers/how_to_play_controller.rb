# frozen_string_literal: true

# How BlindJam works, as a short film with its steps next to it. Open to everybody.
class HowToPlayController < ApplicationController
  CUTS = %w[wide tall].freeze

  skip_before_action :authenticate_user!, only: :show

  # Not in the assets: it plays a commercial song, which only testers may hear.
  def self.tester_film(cut)
    Rails.root.join("private/films/how-to-play-#{cut}-testers.mp4")
  end

  def show; end

  def film
    path = self.class.tester_film(CUTS.find { |cut| cut == params[:cut] })
    return head :forbidden unless SongDemo.open_to?(current_user)
    return head :not_found unless path.exist?

    # Rack::Files answers the pieces browsers ask for when somebody jumps ahead.
    status, headers, body = Rack::Files.new(nil).serving(request, path.to_s)
    response.headers.merge!(headers.except("last-modified").merge("cache-control" => "private, no-store", "content-type" => "video/mp4"))
    self.status = status
    self.response_body = body
  end
end
