# frozen_string_literal: true

# How BlindJam works, as a short film with its steps next to it. Open to everybody.
class HowToPlayController < ApplicationController
  CUTS = %w[wide tall].freeze

  skip_before_action :authenticate_user!
  before_action :authenticate_user!, only: :film, unless: -> { Setting.test_film_for_everybody? }

  # Not in the assets: it plays a commercial song, so only testers get it unless an admin opens it to everybody.
  def self.tester_film(cut)
    Rails.root.join("private/films/how-to-play-#{cut}-testers.mp4")
  end

  def self.tester_film_for?(user)
    Setting.test_film_for_everybody? || SongDemo.open_to?(user)
  end

  def show; end

  def film
    path = self.class.tester_film(CUTS.find { |cut| cut == params[:cut] })
    return head :forbidden unless self.class.tester_film_for?(current_user)
    return head :not_found unless path.exist?

    # Rack::Files answers the pieces browsers ask for when somebody jumps ahead.
    status, headers, body = Rack::Files.new(nil).serving(request, path.to_s)
    response.headers.merge!(headers.except("last-modified").merge("cache-control" => "private, no-store", "content-type" => "video/mp4"))
    self.status = status
    self.response_body = body
  end
end
