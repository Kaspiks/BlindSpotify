# frozen_string_literal: true

# Is what somebody typed the title or the artist? Forgives small typing mistakes, accents and "(Remastered 2011)".
module SongGuess
  SWAPS = { "$" => "s", "!" => "i", "&" => " and ", "ø" => "o", "ł" => "l", "ß" => "ss" }.freeze

  module_function

  def title?(guess, title)
    main = title.to_s.gsub(/[(\[].*?[)\]]/, " ").sub(/\s[-–]\s.*\z/, " ")
    same?(guess, main.presence || title) || same?(guess, title)
  end

  # Any one of several artists is enough.
  def artist?(guess, artist)
    [artist, *artist.to_s.split(/,|;| x | feat\.? | ft\.? | & | and /i)].any? { |one| same?(guess, one.sub(/\Athe\s+/i, "")) || same?(guess, one) }
  end

  def same?(guess, right)
    guess, right = plain(guess), plain(right)
    return false if guess.empty? || right.empty?
    return true if guess.delete(" ") == right.delete(" ")
    return true if part?(guess, right)

    longest = [guess.size, right.size].max
    allowed = longest < 5 ? 0 : (1 + longest / 12)
    DidYouMean::Levenshtein.distance(guess, right) <= allowed
  end

  # "it was billie jean" for "Billie Jean", and "bohemian" for "Bohemian Rhapsody", but not "the" for "The Wall".
  def part?(guess, right)
    short, long = [guess, right].sort_by(&:size)
    short.size >= 4 && " #{long} ".include?(" #{short} ") && short.size >= long.size * 0.45
  end

  def plain(text)
    text = text.to_s.downcase.gsub(Regexp.union(SWAPS.keys), SWAPS)
    text.unicode_normalize(:nfd).gsub(/\p{Mn}/, "").gsub(/['’`]/, "").gsub(/[^\p{L}\p{N}]+/, " ").strip
  end
end
