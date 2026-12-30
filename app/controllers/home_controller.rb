# frozen_string_literal: true

# The front page: a menu for signed-in people, a demo and the join form for everyone else.
class HomeController < ApplicationController
  RECENT_PLAYLISTS = 4

  skip_before_action :authenticate_user!, only: [:index]

  def index
    return unless user_signed_in?

    @unfinished_game = current_user.games.active.recent.includes(:playlist).find { |game| !game.finished? }
    @recent_playlists = current_user.access.playlists(:view).where.not(import_status: 'failed').includes(:tracks)
                                    .order(created_at: :desc).limit(RECENT_PLAYLISTS)
  end
end
