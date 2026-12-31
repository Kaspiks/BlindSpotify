# frozen_string_literal: true

# How to bring your own songs, as a short film with its steps next to it. Open to everybody.
class HowToImportController < ApplicationController
  include SendsFilm

  skip_before_action :authenticate_user!, only: :show

  # The same film with commercial songs. It is not in git, and only people who are signed in get it.
  def self.member_film(cut)
    Rails.root.join("private/films/how-to-import-#{cut}-members.mp4")
  end

  def show; end

  def film
    send_film(self.class.member_film(HowToPlayController::CUTS.find { |cut| cut == params[:cut] }))
  end
end
