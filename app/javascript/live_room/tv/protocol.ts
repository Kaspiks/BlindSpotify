import type { GuessMatchDetail, RoundResultKind } from "../domain/types"
import type { RoomSessionStatus, RoundPhase } from "../domain/phases"
import type { CardId, HandCard, Mix, Stem } from "./cards"
import type { Bet, GameMode, Outcome, Pick, SongCard, Target } from "./table"

/** What a phone may ask the TV to do. The server adds the sender's id from its signed token. */
export type TvIntent =
  | { kind: "hello" }
  | { kind: "start_game" }
  | { kind: "next_round" }
  | { kind: "finish_game" }
  | { kind: "play_again" }
  | { kind: "submit_guess"; text: string; year?: string }
  | { kind: "claim_steal" }
  | { kind: "submit_steal"; text: string; year?: string }
  | { kind: "play_card"; card: CardId; stem?: Stem; part?: string; amount?: number; round?: number }
  | { kind: "remove_player"; player_id: string }
  /** Lobby, captain only. */
  | { kind: "set_mode"; mode?: GameMode; target?: Target }
  /** Card modes, on your turn. `slot` counts gaps from 0 (before the first card); year mode sends `year` instead. */
  | { kind: "aim"; slot?: number; year?: number }
  /** `text` is the title and, in Timeline, `year` the exact year: each earns a token when right. */
  | { kind: "lock_in"; slot?: number; year?: number; text?: string }
  | { kind: "swap_song" }
  | { kind: "buy_card" }
  /** Card modes, on a rival's turn once they have locked in. */
  | { kind: "challenge"; slot?: number; year?: number }
  | { kind: "pass" }

export type CardPlay = { playerId: string; card: CardId; stem?: Stem; part?: string; amount?: number }

export type PublicPlayer = {
  id: string
  name: string
  /** Points, or in the card modes the number of song cards. */
  score: number
  online: boolean
  cards: HandCard[]
  tokens: number
  /** Songs won, oldest first. They have all been revealed. */
  timeline: Omit<SongCard, "id" | "artworkUrl">[]
}

export type PublicTable = {
  /** Where the player put the song. Null until they lock in; both parts null when they ran out of time. */
  answer: Pick | null
  bets: Bet[]
  passed: string[]
  /** Players who can still challenge. The card turns over when this is empty. */
  waitingFor: string[]
  /** Only present once the round is resolved. */
  outcome: Outcome | null
}

export type PublicSong = {
  title: string
  artist: string
  year?: number | string
  albumName?: string
  artworkUrl?: string
}

export type PublicRound = {
  number: number
  phase: RoundPhase
  activePlayerId: string
  stealPlayerId: string | null
  /** Time left rather than a deadline, because phone clocks differ from the TV's. */
  remainingMs: number | null
  limitSeconds?: number
  wrongGuesses: { playerId: string; text: string }[]
  result: {
    kind: RoundResultKind
    winnerPlayerId?: string
    points: number
    matchDetail?: GuessMatchDetail
  } | null
  mixer: boolean
  parts: Partial<Record<Stem, string[]>>
  mix: Mix
  /** Stems of the song now playing; empty when it is not split. */
  stems: Stem[]
  plays: CardPlay[]
  /** Card modes only. */
  table: PublicTable | null
  /** Only present once the round is resolved. */
  song: PublicSong | null
}

/** Everything the TV tells the phones. It never holds the answer of a round still being played. */
export type TvPublicState = {
  /** When this TV screen was opened; the most recently opened screen is the one in charge. */
  tvStartedAt: number
  tvId: string
  /** Rises with every message, so late deliveries can be dropped. */
  seq: number
  status: RoomSessionStatus
  captainId: string | null
  hasPlaylist: boolean
  mode: GameMode
  target: Target
  /** The next step ends the game. */
  hasWinner: boolean
  players: PublicPlayer[]
  round: PublicRound | null
}

/** True when `next` should replace `prev` on a phone. */
export function isNewerState(prev: TvPublicState | null, next: TvPublicState): boolean {
  if (!prev) return true
  if (next.tvId !== prev.tvId) return next.tvStartedAt >= prev.tvStartedAt
  return next.seq > prev.seq
}
