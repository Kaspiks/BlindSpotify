/** Everything here is in rem. */
type RowInput = {
  count: number
  /** The song being played for: in a gap, or beside the row while nobody has said where it goes. */
  song?: number | "waiting"
  width: number
  card: number
  gap: number
}

export type RowPlaces = {
  /** Left edges, from the left end of the row. */
  cards: number[]
  song: number | null
  /** The middle of every place a song can go, 0 is before the first card. */
  gaps: number[]
  /** How much of a card shows when the next one lies on it; null when they lie side by side. */
  strip: number | null
}

/**
 * Cards in a row. Too many for the width lie on each other like a hand of cards, with the left strip of each showing.
 * The song always shows in full. Cards only move aside for it, they never change size or distance.
 */
export function placeRow({ count, song, width, card, gap }: RowInput): RowPlaces {
  const spare = song === undefined ? 0 : card + gap
  const step = count > 1 ? Math.min(card + gap, (width - card - spare) / (count - 1)) : card + gap
  const full = count ? spare + (count - 1) * step + card : card
  const left = (width - full) / 2
  const slot = typeof song === "number" ? song : count
  const cards = Array.from({ length: count }, (_, i) => left + i * step + (i >= slot ? spare : 0))

  return {
    cards,
    song: song === undefined ? null : song === "waiting" ? left + full - card : left + slot * step,
    gaps: [...cards.map((x) => x - gap / 2), count ? cards[count - 1]! + card + gap / 2 : width / 2],
    strip: step < card ? step : null
  }
}
