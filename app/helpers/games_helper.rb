# frozen_string_literal: true

# Words for the three ways to play alone (SoloModes).
module GamesHelper
  # Songs of one decade have the same frame, the same as decadeTone in ui/SongCard.tsx.
  def decade_tone(year)
    DesignHelper::SLATS[(year.to_i / 10) % 5]
  end

  # "Before 1984", "Between 1984 and 1991", "After 1991"
  def place_name(cards, slot)
    place_between(slot.zero? ? nil : cards[slot - 1]&.release_year, cards[slot]&.release_year)
  end

  def place_between(from, to)
    text = "games.answer_timeline"
    return t("#{text}.beside", year: from) if from && from == to
    return t("#{text}.between", from: from, to: to) if from && to

    from ? t("#{text}.after", year: from) : t("#{text}.before", year: to)
  end

  def verdict_title(game)
    result = game.round
    return t("games.verdict.spot_on") if result["off"]&.zero?
    return t("games.verdict.years_off", count: result["off"]) if result["off"]

    t(result["right"] ? "games.verdict.right" : "games.verdict.wrong")
  end

  def verdict_text(game)
    result = game.round
    if game.mode == "classic"
      return t("games.verdict.said", answer: result["guess"]) unless result["right"]

      return t("games.verdict.#{result["title"] && result["artist"] ? "both" : (result["title"] ? "title" : "artist")}")
    end
    return t("games.verdict.card") if result["right"]

    return t("games.verdict.no_card") if result["year"].nil? && game.mode == "year"

    game.mode == "year" ? t("games.verdict.too_far", year: result["year"]) : t("games.verdict.belongs", place: place_between(*result["around"]))
  end
end
