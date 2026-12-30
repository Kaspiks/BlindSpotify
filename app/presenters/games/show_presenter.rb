# frozen_string_literal: true

module Games
  class ShowPresenter < ::ShowPresenter
    delegate :current_track, :current_track_index, :total_tracks, :tracks_played,
             :tracks_remaining, :progress_percentage, :tracks_revealed, :finished?,
             :completed?, :active?, :playlist, :mode, :card_mode?, :cards, :cards_to_win, :won?, :named_right, to: :object

    attr_reader :revealed

    def initialize(object:, revealed: false, decorator: nil)
      super(object: object, decorator: decorator)
      @revealed = revealed
    end

    def page_title
      t_context(".page_title", playlist_name: playlist.name)
    end

    def track_counter
      t_context(".track_counter", current: current_track_index + 1, total: total_tracks)
    end

    # "Timeline, song 5, 3 of 7 cards" or "Song 9 of 24, 80s"
    def round_line
      return t_context(".round_line", game: I18n.t("games.modes.#{mode}.name"), song: current_track_index + 1, cards: cards_label) if card_mode?

      [track_counter, playlist.genre&.value].compact.join(", ")
    end

    def cards_label
      t_context(".cards", count: cards_to_win, won: cards.size)
    end

    # The Jammer is sorry only when there was an answer and it was wrong.
    def missed?
      result = object.round
      result.present? && !result["right"] && (card_mode? || result["guess"].present?)
    end

    def progress_label
      t_context(".progress.played", count: tracks_played)
    end

    def remaining_label
      t_context(".progress.remaining", count: tracks_remaining)
    end

    def mystery_text
      I18n.t("games.modes.#{mode}.question")
    end

    def mystery_hint
      I18n.t("games.modes.#{mode}.text")
    end

    def reveal_button_label
      I18n.t("games.modes.#{mode}.open")
    end

    def skip_button_label
      t_context(".actions.skip")
    end

    def next_button_label
      t_context(".actions.next")
    end

    def abandon_button_label
      t_context(".actions.abandon")
    end

    def abandon_confirmation
      t_context(".confirmations.abandon")
    end

    def back_label
      t_context(".navigation.back")
    end

    def playing_from_label
      t_context(".playlist_info.playing_from")
    end

    def no_preview_message
      t_context(".no_preview")
    end

    # Finished game
    def finished_title
      return t_context(".finished.won_title") if completed? && won?

      completed? ? t_context(".finished.completed_title") : t_context(".finished.ended_title")
    end

    def finished_description
      t_context(".finished.description")
    end

    # label, number, colour
    def finished_bars
      played = [stats_played_label, tracks_played, "guitar"]
      return [[t_context(".finished.stats.cards"), cards.size, "melody"], played] if card_mode?

      [[stats_total_label, total_tracks, "melody"], played, [t_context(".finished.stats.named"), named_right, "bass"]]
    end

    def stats_played_label
      t_context(".finished.stats.played")
    end

    def stats_total_label
      t_context(".finished.stats.total")
    end

    def play_again_label
      t_context(".finished.actions.play_again")
    end

    def view_history_label
      t_context(".finished.actions.view_history")
    end
  end
end
