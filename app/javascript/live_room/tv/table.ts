/**
 * The two card modes. Players collect songs as cards and pay with tokens.
 *
 * Timeline: put the song in the right place between the cards you already have.
 * Year: say the year it came out; whoever is closest gets the card.
 *
 * In both, the others may pay a token to say the player is wrong, and take the card if they are right.
 * No sound or network code, so phones use it as well.
 */

export const MODES = ["classic", "timeline", "year"] as const
export type GameMode = (typeof MODES)[number]

export const MODE_INFO: Record<GameMode, { name: string; text: string }> = {
  classic: { name: "Name it", text: "Say the title or the artist. Miss it, and the others can steal the points." },
  timeline: { name: "Timeline", text: "Put each song in order between the cards you have. Others can pay a token to take it." },
  year: { name: "Name the year", text: "Say the year. Others can pay a token to say a different one. The closest gets the card." }
}

/** Cards needed to win. */
export const TARGETS = [5, 7, 10] as const
export type Target = (typeof TARGETS)[number]

export const START_TOKENS = 2
export const MAX_TOKENS = 5
export const ANSWER_SEC = 60
export const CHALLENGE_SEC = 20
/** What tokens buy on your own turn. A challenge costs one. */
export const SWAP_PRICE = 1
export const CARD_PRICE = 3
/** Further off than this wins no card. */
export const YEAR_REACH = 5
export const FIRST_YEAR = 1900

export type SongCard = { id: string; title: string; artist: string; year: number; artworkUrl?: string }

/** Where a song goes. `slot` 0 is before the first card, `cards.length` after the last. */
export type Pick = { slot: number | null; year: number | null }
export type Bet = Pick & { playerId: string }

export type Outcome = {
  year: number
  /** Whoever was up had it right. In year mode: was the closest. */
  ownerRight: boolean
  /** Who gets the card. */
  winnerPlayerId: string | null
  /** What the player typed for a token, and whether it was right. Only shown once the answer is out. */
  titleGuess: string
  yearGuess: number | null
  titleRight: boolean
  yearRight: boolean
  tokensWon: number
}

/** What is on the table this round. */
export type TableRound = {
  /** Where the player is holding the card right now; becomes the answer when time runs out. */
  aim: Pick
  answer: (Pick & { title: string; bonusYear: number | null }) | null
  bets: Bet[]
  /** Players who will not challenge this round. */
  passed: string[]
  outcome: Outcome | null
}

export const NO_PICK: Pick = { slot: null, year: null }
export const emptyTable = (): TableRound => ({ aim: NO_PICK, answer: null, bets: [], passed: [], outcome: null })

type Dated = { year: number }

/** Songs of the same year may stand in either order. */
export function slotIsRight(cards: Dated[], slot: number, year: number): boolean {
  const before = cards[slot - 1]
  const after = cards[slot]
  return (!before || before.year <= year) && (!after || year <= after.year)
}

export function insertCard(cards: SongCard[], card: SongCard): SongCard[] {
  const at = cards.findIndex((c) => c.year > card.year)
  return at < 0 ? [...cards, card] : [...cards.slice(0, at), card, ...cards.slice(at)]
}

/** "Before 1984", "Between 1984 and 1991", "After 1991". */
export function describeSlot(cards: Dated[], slot: number): string {
  const before = cards[slot - 1]
  const after = cards[slot]
  if (before && after) return before.year === after.year ? `Next to ${before.year}` : `Between ${before.year} and ${after.year}`
  if (after) return `Before ${after.year}`
  return before ? `After ${before.year}` : "First card"
}

export const describePick = (mode: GameMode, cards: Dated[], pick: Pick): string =>
  mode === "year"
    ? pick.year == null
      ? "No year"
      : String(pick.year)
    : pick.slot == null
      ? "No place"
      : describeSlot(cards, pick.slot)

/** Is this a place or year somebody can still pick? */
export function pickIsFree(mode: GameMode, cards: Dated[], pick: Pick, taken: Pick[]): boolean {
  if (mode === "year") {
    return pick.year != null && pick.year >= FIRST_YEAR && !taken.some((t) => t.year === pick.year)
  }
  return pick.slot != null && pick.slot >= 0 && pick.slot <= cards.length && !taken.some((t) => t.slot === pick.slot)
}

/** Who gets the card. Whoever was up wins a tie; between challengers the first one does. */
export function decide(mode: GameMode, ownerId: string, cards: Dated[], answer: Pick | null, bets: Bet[], year: number): string | null {
  const all: Bet[] = answer ? [{ ...answer, playerId: ownerId }, ...bets] : bets
  if (mode === "timeline") return all.find((b) => b.slot != null && slotIsRight(cards, b.slot, year))?.playerId ?? null

  let best: { playerId: string; off: number } | null = null
  for (const b of all) {
    if (b.year == null) continue
    const off = Math.abs(b.year - year)
    if (off <= YEAR_REACH && (!best || off < best.off)) best = { playerId: b.playerId, off }
  }
  return best?.playerId ?? null
}
