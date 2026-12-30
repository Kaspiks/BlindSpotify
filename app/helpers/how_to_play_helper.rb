# frozen_string_literal: true

# The tutorial film. docs/how-to-play.md says how it was made.
module HowToPlayHelper
  # When each step starts, in seconds. The texts are in player.en.yml under the same names.
  FILM_STEPS = { idea: 0, ways: 5.4, host: 13.5, join: 20.4, turn: 32.2, steal: 38.3, reveal: 44.5, cards: 49.7,
                 more: 59.2, start: 71 }.freeze
  FILM_SECONDS = 77

  # The films are in public/films, not in the assets: jumping ahead needs a server that can send part of a file.
  # Browsers keep them for a long time, so a new film gets a new number.
  FILM_VERSION = 2

  # Testers hear a real song in it. That sound may not be public, so it has its own address.
  def film_url(cut)
    tester = HowToPlayController.tester_film(cut).exist? && SongDemo.open_to?(current_user)
    tester ? how_to_play_film_path(cut) : "/films/how-to-play-#{cut}-#{FILM_VERSION}.mp4"
  end

  def film_clock(seconds)
    format("%d:%02d", *seconds.floor.divmod(60))
  end
end
