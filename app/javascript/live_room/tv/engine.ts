import type { CardPayload, GameState, Player, Round, RoomState } from "../domain/types"
import { createInitialRoomState } from "../lib/game/initialState"
import {
  advanceToNextTurn,
  attachScannedCardToRound,
  beginPlayback,
  claimSteal,
  expireMainGuess,
  expireStealPhase,
  finishGame,
  parseReleaseYear,
  startGame,
  submitMainGuess,
  submitStealGuess,
  type TransitionResult
} from "../lib/game/transitions"
import {
  CARDS,
  adjustment,
  roleCards,
  STEMS,
  dealHand,
  originalMix,
  playOnMix,
  refillHand,
  stemChoices,
  whyNot,
  type CardId,
  type HandCard,
  type Mix,
  type Stem
} from "./cards"
import type { CardPlay, PublicTable, TvIntent, TvPublicState } from "./protocol"
import {
  ANSWER_SEC,
  CARD_PRICE,
  CHALLENGE_SEC,
  MAX_TOKENS,
  MODES,
  NO_PICK,
  START_TOKENS,
  SWAP_PRICE,
  TARGETS,
  decide,
  emptyTable,
  insertCard,
  pickIsFree,
  type GameMode,
  type Pick,
  type SongCard,
  type TableRound,
  type Target
} from "./table"
import { isTitle } from "../lib/game/matching"

/** The whole game, held by the TV. Phones only ever see `toPublicState` of it. */
export type TvSession = {
  room: RoomState
  game: GameState
  /** Kept across "play again", so an evening does not repeat songs. */
  playedTrackIds: string[]
  hands: Record<string, HandCard[]>
  /** What cards have done to the current song. */
  mix: Mix
  /** Cards played this round, oldest first. */
  plays: CardPlay[]
  /** The playlist has songs split into stems, so stem cards are dealt. */
  hasStems: boolean
  mode: GameMode
  /** Cards needed to win in the card modes. */
  target: Target
  /** Songs each player has won, oldest song first. */
  timelines: Record<string, SongCard[]>
  tokens: Record<string, number>
  /** Players waiting for a card from the pile, one entry per card. The runtime fetches the songs. */
  owed: string[]
  table: TableRound
}

export type StepResult = { ok: true; session: TvSession } | { ok: false; reason: string }

/** Actor id for someone pressing a button on the TV itself. */
export const TV_ACTOR = "tv"

export function createTvSession(code: string, roomId: string, hasStems = false): TvSession {
  const { room, game } = createInitialRoomState({
    code,
    roomNumericId: roomId,
    hostId: "",
    hostDisplayName: "",
    mode: "online"
  })
  return {
    room: { ...room, players: [] },
    game: { ...game, turnOrder: [] },
    playedTrackIds: [],
    hands: {},
    mix: originalMix(),
    plays: [],
    hasStems,
    mode: "classic",
    target: 7,
    ...noCards()
  }
}

const noCards = () => ({ timelines: {}, tokens: {}, owed: [], table: emptyTable() })

/** Playing for cards and tokens rather than points. */
export const isCardGame = (session: { mode: GameMode }): boolean => session.mode !== "classic"

/** The player whose phone gets the start and next buttons: the room's host if playing, else whoever joined first. */
export function captainId(players: Player[]): string | null {
  return (players.find((p) => p.isHost) ?? players[0])?.id ?? null
}

function joinOrder(a: Player, b: Player): number {
  return Number(a.id.replace(/\D/g, "")) - Number(b.id.replace(/\D/g, ""))
}

function step(session: TvSession, out: TransitionResult): StepResult {
  if (!out.ok) return out
  return { ok: true, session: { ...session, room: out.room, game: out.game } }
}

/** Takes the server's list of who is in the room. Scores and turn order stay the TV's. */
export function syncPlayers(session: TvSession, serverPlayers: Player[], random = Math.random): TvSession {
  const { room, game } = session
  const known = new Map(room.players.map((p) => [p.id, p]))
  const players = [...serverPlayers].sort(joinOrder).map((p) => {
    const old = known.get(p.id)
    return old ? { ...old, displayName: p.displayName, isHost: p.isHost } : { ...p, score: 0 }
  })
  const present = new Set(players.map((p) => p.id))

  const kept = game.turnOrder.filter((id) => present.has(id))
  const joined = players.map((p) => p.id).filter((id) => !game.turnOrder.includes(id))
  // Whoever leaves from a seat up to the current one shifts the seats after it down by one.
  const leftBefore = game.turnOrder.slice(0, game.activePlayerIndex + 1).filter((id) => !present.has(id)).length

  const synced = {
    ...session,
    room: { ...room, players },
    game: { ...game, turnOrder: [...kept, ...joined], activePlayerIndex: game.activePlayerIndex - leftBefore }
  }
  return room.status === "lobby" ? synced : dealMissingHands(seat(synced), random)
}

/** In a card mode everybody starts with tokens, and in Timeline with one card to build on. */
function seat(session: TvSession): TvSession {
  if (!isCardGame(session)) return session
  const present = new Set(session.room.players.map((p) => p.id))
  const isNew = [...present].filter((id) => session.tokens[id] == null)
  const owed = session.owed.filter((id) => present.has(id))
  if (!isNew.length && owed.length === session.owed.length) return session
  return {
    ...session,
    tokens: { ...session.tokens, ...Object.fromEntries(isNew.map((id) => [id, START_TOKENS])) },
    timelines: { ...session.timelines, ...Object.fromEntries(isNew.map((id) => [id, []])) },
    owed: session.mode === "timeline" ? [...owed, ...isNew] : owed
  }
}

/** Swapping the song costs a token in the card modes, so the card that does it for free is not dealt. */
const leftOut = (session: TvSession): CardId[] => (isCardGame(session) ? ["swap_song"] : [])

function dealMissingHands(session: TvSession, random: () => number): TvSession {
  const hands = Object.fromEntries(
    session.room.players.map((p) => [p.id, session.hands[p.id] ?? dealHand(session.hasStems, random, leftOut(session))])
  )
  return { ...session, hands }
}

/** A new round starts from the original mix, and whoever is up gets their used cards replaced. */
function newRound(session: TvSession, random: () => number): TvSession {
  const dealt = dealMissingHands(seat({ ...session, mix: originalMix(), plays: [], table: emptyTable() }), random)
  const activeId = dealt.game.currentRound?.activePlayerId
  if (!activeId || !dealt.hands[activeId]) return dealt
  return { ...dealt, hands: { ...dealt.hands, [activeId]: refillHand(dealt.hands[activeId], session.hasStems, random, leftOut(session)) } }
}

export function songStems(session: TvSession): Stem[] {
  const names = session.game.currentRound?.card?.layers?.map((l) => l.name) ?? []
  return STEMS.filter((s) => names.includes(s))
}

function mixerParts(session: TvSession): Partial<Record<Stem, string[]>> {
  const layers = session.game.currentRound?.card?.layers ?? []
  const parts: Partial<Record<Stem, string[]>> = {}
  for (const stem of STEMS) {
    const names = layers.flatMap((layer) => layer.name === stem && layer.part ? [layer.part] : [])
    if (names.length > 1 || (names.length && names[0] !== stem)) parts[stem] = names
  }
  return parts
}

/** What the room hears: once the answer is out, the song as it was made. */
export function audibleMix(session: TvSession): Mix {
  return session.game.currentRound?.phase === "resolved" ? originalMix() : session.mix
}

function playCard(session: TvSession, playerId: string, intent: Extract<TvIntent, { kind: "play_card" }>, now: number): StepResult {
  const { game, hands, mix, plays } = session
  const { card: id, stem, part } = intent
  const round = game.currentRound
  if (round?.phase !== "main_guess_open") return refuse("not_while_guessing")
  if (!session.room.players.some((player) => player.id === playerId)) return refuse("not_in_game")
  if (plays.some((p) => p.playerId === playerId)) return refuse("one_card_per_round")
  const myTurn = round.activePlayerId === playerId
  const mixer = round.card?.mixer === true
  if ((mixer || intent.round != null) && Number(intent.round) !== round.number) return refuse("wrong_round")
  if (mixer ? !roleCards(myTurn).includes(id) : !hands[playerId]?.some((c) => c.id === id && !c.used)) {
    return refuse("card_not_in_hand")
  }

  const table = { mix, stems: songStems(session), parts: mixer ? mixerParts(session) : {} }
  const problem = whyNot(id, table, myTurn)
  if (problem) return refuse(problem)
  const picked = stemChoices(id, table).find((choice) => choice.stem === stem && choice.part === part)
  if (CARDS[id].picksStem ? !picked : stem != null || part != null) return refuse("stem_not_available")

  // ActionCable serializes scalar fields as strings. Each card owns its range.
  const range = mixer && adjustment(id)
  const amount = intent.amount == null ? undefined : Number(intent.amount)
  if (amount != null && (!range || !Number.isInteger(amount) || amount % 5 || amount < range.min || amount > range.max)) {
    return refuse("invalid_amount")
  }
  const next: TvSession = {
    ...session,
    hands: mixer ? hands : { ...hands, [playerId]: hands[playerId]!.map((c) => (c.id === id ? { ...c, used: true } : c)) },
    mix: playOnMix(id, table, picked, now, amount),
    plays: [...plays, { playerId, card: id, ...picked, amount }]
  }
  if (id !== "swap_song") return { ok: true, session: next }
  return { ok: true, session: withoutSong(next, round) }
}

/** Back to the moment before a song was found; `startSong` then opens guessing with a full clock. */
function withoutSong(session: TvSession, round: Round): TvSession {
  return {
    ...session,
    game: {
      ...session.game,
      currentRound: { ...round, card: null, attachedCardId: null, phase: "loading_track" },
      phaseStartedAt: null,
      phaseDeadlineAt: null
    }
  }
}

const refuse = (reason: string): StepResult => ({ ok: false, reason })

/** Phones send text; anything that is not a whole number counts as no choice. */
function whole(value: unknown): number | null {
  const text = String(value ?? "").trim()
  return /^\d{1,4}$/.test(text) ? Number(text) : null
}

const pickFrom = (mode: GameMode, intent: { slot?: unknown; year?: unknown }): Pick =>
  mode === "year" ? { slot: null, year: whole(intent.year) } : { slot: whole(intent.slot), year: null }

/** Players who can still challenge: not the one who is up, with a token, and not done yet. */
export function waitingFor(session: TvSession): string[] {
  const { game, room, table, tokens } = session
  if (!isCardGame(session) || game.currentRound?.phase !== "steal_open") return []
  return room.players
    .map((p) => p.id)
    .filter(
      (id) =>
        id !== game.currentRound!.activePlayerId &&
        (tokens[id] ?? 0) > 0 &&
        !table.passed.includes(id) &&
        !table.bets.some((b) => b.playerId === id)
    )
}

const cardsOf = (session: TvSession, id: string): SongCard[] => session.timelines[id] ?? []

/** The player's answer is fixed, and the others get their chance to say it is wrong. */
function lockIn(session: TvSession, pick: Pick, title: string, bonusYear: number | null, now: number): TvSession {
  const { game } = session
  const round = game.currentRound!
  const free = pickIsFree(session.mode, cardsOf(session, round.activePlayerId), pick, [])
  return settle(
    {
      ...session,
      table: {
        ...session.table,
        aim: NO_PICK,
        answer: { ...(free ? pick : NO_PICK), title, bonusYear: session.mode === "year" ? pick.year : bonusYear }
      },
      game: {
        ...game,
        currentRound: { ...round, phase: "steal_open" },
        phaseStartedAt: now,
        phaseDeadlineAt: now + CHALLENGE_SEC * 1000,
        timerGeneration: game.timerGeneration + 1
      }
    },
    now
  )
}

/** Turns the card over once nobody is left to challenge, or time is up. */
function settle(session: TvSession, now: number): TvSession {
  const { game } = session
  const timeUp = game.phaseDeadlineAt != null && now >= game.phaseDeadlineAt
  if (game.currentRound?.phase !== "steal_open" || (!timeUp && waitingFor(session).length)) return session
  return turnOver(session)
}

function turnOver(session: TvSession): TvSession {
  const { game, mode, table } = session
  const round = game.currentRound!
  const song = songCard(round.card)
  if (!song) return session
  const ownerId = round.activePlayerId
  const present = new Set(session.room.players.map((p) => p.id))
  const bets = table.bets.filter((b) => present.has(b.playerId))
  const answer = present.has(ownerId) ? table.answer : null
  const winner = decide(mode, ownerId, cardsOf(session, ownerId), answer, bets, song.year)

  const titleGuess = table.answer?.title ?? ""
  const yearGuess = table.answer?.bonusYear ?? null
  const titleRight = isTitle(titleGuess, song.title)
  const yearRight = yearGuess === song.year
  const had = session.tokens[ownerId] ?? 0
  const has = Math.min(MAX_TOKENS, had + Number(titleRight) + Number(yearRight))

  const resolved: Round = {
    ...round,
    phase: "resolved",
    result: {
      kind: !winner ? "no_points" : winner === ownerId ? "main_correct" : "steal_correct",
      winnerPlayerId: winner ?? undefined,
      pointsAwarded: winner ? { [winner]: 1 } : {}
    }
  }
  return scored({
    ...session,
    tokens: { ...session.tokens, [ownerId]: has },
    timelines: winner ? { ...session.timelines, [winner]: insertCard(cardsOf(session, winner), song) } : session.timelines,
    table: {
      ...table,
      outcome: {
        year: song.year,
        ownerRight: winner === ownerId,
        winnerPlayerId: winner,
        titleGuess,
        yearGuess,
        titleRight,
        yearRight,
        tokensWon: has - had
      }
    },
    room: { ...session.room, status: "round_result" },
    game: {
      ...game,
      currentRound: resolved,
      roundHistory: [...game.roundHistory, resolved],
      phaseDeadlineAt: null,
      phaseStartedAt: null,
      timerGeneration: game.timerGeneration + 1
    }
  })
}

/** In the card modes the score is the number of cards. */
function scored(session: TvSession): TvSession {
  const players = session.room.players.map((p) => ({ ...p, score: cardsOf(session, p.id).length }))
  return { ...session, room: { ...session.room, players } }
}

export function songCard(card: CardPayload | null | undefined): SongCard | null {
  const year = parseReleaseYear(card?.year)
  if (!card?.songId || year == null) return null
  return { id: card.songId, title: card.title ?? "", artist: card.artist ?? "", year, artworkUrl: card.artworkUrl }
}

/**
 * Who gets the next card from the pile. Not while others challenge: a new card would move the places they point at.
 */
export function nextOwed(session: TvSession): string | null {
  return session.game.currentRound?.phase === "steal_open" ? null : (session.owed[0] ?? null)
}

/** Gives the next waiting player a card from the pile. */
export function dealCard(session: TvSession, payload: CardPayload): StepResult {
  const playerId = nextOwed(session)
  if (!playerId) return refuse("nobody_waits")
  const card = songCard(payload)
  if (!card) return refuse("song_without_year")
  const isUp = session.game.currentRound?.activePlayerId === playerId
  return {
    ok: true,
    session: scored({
      ...session,
      owed: session.owed.slice(1),
      playedTrackIds: [...session.playedTrackIds, card.id],
      timelines: { ...session.timelines, [playerId]: insertCard(cardsOf(session, playerId), card) },
      table: isUp ? { ...session.table, aim: NO_PICK } : session.table
    })
  }
}

/** Somebody has enough cards. If several do, the order is cards, then tokens. */
export function hasWinner(session: TvSession): boolean {
  return isCardGame(session) && session.room.players.some((p) => p.score >= session.target)
}

function atTheTable(session: TvSession, intent: TvIntent, actorId: string, now: number): StepResult {
  const { game, mode, table, tokens } = session
  const round = game.currentRound
  if (!isCardGame(session) || !round) return refuse("not_a_card_game")
  const mine = round.activePlayerId === actorId
  const purse = tokens[actorId] ?? 0

  if (intent.kind === "challenge" || intent.kind === "pass") {
    if (!waitingFor(session).includes(actorId)) return refuse("cannot_challenge")
    if (intent.kind === "pass") {
      return { ok: true, session: settle({ ...session, table: { ...table, passed: [...table.passed, actorId] } }, now) }
    }
    const pick = pickFrom(mode, intent)
    const taken = [...(table.answer ? [table.answer] : []), ...table.bets]
    if (!pickIsFree(mode, cardsOf(session, round.activePlayerId), pick, taken)) return refuse("place_taken")
    const paid = {
      ...session,
      tokens: { ...tokens, [actorId]: purse - 1 },
      table: { ...table, bets: [...table.bets, { ...pick, playerId: actorId }] }
    }
    return { ok: true, session: settle(paid, now) }
  }

  if (!mine) return refuse("not_your_turn")
  if (round.phase !== "main_guess_open") return refuse("not_while_guessing")
  switch (intent.kind) {
    case "aim":
      return { ok: true, session: { ...session, table: { ...table, aim: pickFrom(mode, intent) } } }
    case "lock_in": {
      const pick = pickFrom(mode, intent)
      if (!pickIsFree(mode, cardsOf(session, actorId), pick, [])) return refuse("no_choice")
      const bonusYear = mode === "timeline" ? whole(intent.year) : null
      return { ok: true, session: lockIn(session, pick, (intent.text ?? "").trim(), bonusYear, now) }
    }
    case "swap_song":
      if (purse < SWAP_PRICE) return refuse("not_enough_tokens")
      return {
        ok: true,
        session: withoutSong(
          { ...session, mix: originalMix(), table: emptyTable(), tokens: { ...tokens, [actorId]: purse - SWAP_PRICE } },
          round
        )
      }
    case "buy_card":
      if (purse < CARD_PRICE) return refuse("not_enough_tokens")
      return {
        ok: true,
        session: { ...session, owed: [...session.owed, actorId], tokens: { ...tokens, [actorId]: purse - CARD_PRICE } }
      }
    default:
      return refuse(`unhandled:${intent.kind}`)
  }
}

/** With one player there is nobody to steal, so a missed guess goes straight to the answer. */
function skipStealWhenAlone(session: TvSession, now: number): TvSession {
  if (session.room.players.length > 1 || session.game.currentRound?.phase !== "steal_open") return session
  const out = step(session, expireStealPhase(session.room, session.game, now))
  return out.ok ? out.session : session
}

export function applyIntent(session: TvSession, intent: TvIntent, actorId: string, now: number, random = Math.random): StepResult {
  const { room, game } = session
  const inCharge = actorId === TV_ACTOR || actorId === captainId(room.players)

  if (isCardGame(session) && ["submit_guess", "claim_steal", "submit_steal"].includes(intent.kind)) {
    return refuse("other_game_mode")
  }

  switch (intent.kind) {
    case "set_mode": {
      if (!inCharge) return refuse("not_captain")
      if (room.status !== "lobby") return refuse("not_lobby")
      const mode = MODES.find((m) => m === intent.mode) ?? session.mode
      const target = TARGETS.find((t) => t === Number(intent.target)) ?? session.target
      return { ok: true, session: { ...session, mode, target } }
    }
    case "aim":
    case "lock_in":
    case "swap_song":
    case "buy_card":
    case "challenge":
    case "pass":
      return atTheTable(session, intent, actorId, now)
    case "submit_guess": {
      const out = step(session, submitMainGuess(room, game, actorId, intent.text.trim(), now, intent.year))
      return out.ok ? { ok: true, session: skipStealWhenAlone(out.session, now) } : out
    }
    case "claim_steal":
      if (!room.players.some((p) => p.id === actorId)) return { ok: false, reason: "not_in_game" }
      return step(session, claimSteal(room, game, actorId, now))
    case "submit_steal":
      return step(session, submitStealGuess(room, game, actorId, intent.text.trim(), now, intent.year))
    case "play_card":
      return Object.hasOwn(CARDS, intent.card) ? playCard(session, actorId, intent, now) : refuse("unknown_card")
    case "start_game":
    case "next_round": {
      if (!inCharge) return { ok: false, reason: "not_captain" }
      if (intent.kind === "next_round" && hasWinner(session)) return step(session, finishGame(room, game))
      const out = step(session, (intent.kind === "start_game" ? startGame : advanceToNextTurn)(room, game, now))
      return out.ok ? { ok: true, session: newRound(out.session, random) } : out
    }
    case "finish_game":
      if (!inCharge) return { ok: false, reason: "not_captain" }
      if (room.status !== "round_result") return { ok: false, reason: "not_round_result" }
      return step(session, finishGame(room, game))
    case "play_again":
      if (!inCharge) return { ok: false, reason: "not_captain" }
      if (room.status !== "finished") return { ok: false, reason: "not_finished" }
      return {
        ok: true,
        session: {
          ...session,
          hands: {},
          mix: originalMix(),
          plays: [],
          ...noCards(),
          room: { ...room, status: "lobby", players: room.players.map((p) => ({ ...p, score: 0 })) },
          game: { ...game, roundHistory: [], currentRound: null, currentRoundNumber: 0, activePlayerIndex: 0 }
        }
      }
    default:
      return { ok: false, reason: `unhandled:${intent.kind}` }
  }
}

/** Players can only be taken out between rounds, so a turn never loses its player halfway. */
export function canRemovePlayer(session: TvSession, actorId: string): boolean {
  const { status, players } = session.room
  if (actorId !== TV_ACTOR && actorId !== captainId(players)) return false
  return status === "lobby" || status === "round_result"
}

/** Puts a song on the table and opens guessing. Call it when the sound has started. */
export function startSong(session: TvSession, card: CardPayload, now: number): StepResult {
  const round = session.game.currentRound
  if (!round) return { ok: false, reason: "no_active_round" }
  if (isCardGame(session) && !songCard(card)) return refuse("song_without_year")
  const attached = step(
    session,
    attachScannedCardToRound(session.room, session.game, card, round.activePlayerId, now)
  )
  if (!attached.ok) return attached
  const out = step(attached.session, beginPlayback(attached.session.room, attached.session.game, now))
  if (!out.ok || !card.songId) return out
  const started = { ...out.session, playedTrackIds: [...out.session.playedTrackIds, card.songId] }
  if (!isCardGame(started)) return { ok: true, session: started }
  return { ok: true, session: { ...started, game: { ...started.game, phaseDeadlineAt: now + (card.listenSeconds ?? ANSWER_SEC) * 1000 } } }
}

/** Moves the game on when the current phase has run out of time; otherwise returns the same session. */
export function tick(session: TvSession, now: number): TvSession {
  if (session.mix.drumsBackAt != null && now >= session.mix.drumsBackAt) {
    return tick({ ...session, mix: { ...session.mix, drumsBackAt: null } }, now)
  }
  const { room, game, table } = session
  if (isCardGame(session)) {
    if (game.currentRound?.phase === "steal_open") return settle(session, now)
    const timeUp = game.phaseDeadlineAt != null && now >= game.phaseDeadlineAt
    return timeUp && game.currentRound?.phase === "main_guess_open" ? lockIn(session, table.aim, "", null, now) : session
  }
  if (game.phaseDeadlineAt == null || now < game.phaseDeadlineAt) return session
  const expire = game.currentRound?.phase === "main_guess_open" ? expireMainGuess : expireStealPhase
  const out = step(session, expire(room, game, now))
  return out.ok ? skipStealWhenAlone(out.session, now) : session
}

export function toPublicState(
  session: TvSession,
  meta: { tvId: string; tvStartedAt: number; seq: number; hasPlaylist: boolean; online: ReadonlySet<string> },
  now: number
): TvPublicState {
  const { room, game } = session
  const round = game.currentRound
  const resolved = round?.phase === "resolved"
  const winner = round?.result?.winnerPlayerId

  return {
    tvId: meta.tvId,
    tvStartedAt: meta.tvStartedAt,
    seq: meta.seq,
    status: room.status,
    captainId: captainId(room.players),
    hasPlaylist: meta.hasPlaylist,
    mode: session.mode,
    target: session.target,
    hasWinner: hasWinner(session),
    players: room.players.map((p) => ({
      id: p.id,
      name: p.displayName,
      score: p.score,
      online: meta.online.has(p.id),
      cards: round?.card?.mixer
        ? roleCards(round.activePlayerId === p.id).map((id) => ({ id, used: session.plays.some((play) => play.playerId === p.id && play.card === id) }))
        : session.hands[p.id] ?? [],
      tokens: session.tokens[p.id] ?? 0,
      timeline: cardsOf(session, p.id).map(({ title, artist, year }) => ({ title, artist, year }))
    })),
    round: round
      ? {
          number: round.number,
          phase: round.phase,
          activePlayerId: round.activePlayerId,
          stealPlayerId: round.stealLockedPlayerId,
          limitSeconds: round.phase === "main_guess_open" ? round.card?.listenSeconds : undefined,
          remainingMs: game.phaseDeadlineAt == null ? null : Math.max(0, game.phaseDeadlineAt - now),
          wrongGuesses: round.guesses
            .filter((g) => g.isCorrect === false)
            .map((g) => ({ playerId: g.playerId, text: g.text })),
          result: round.result
            ? {
                kind: round.result.kind,
                winnerPlayerId: winner,
                points: winner ? (round.result.pointsAwarded[winner] ?? 0) : 0,
                matchDetail: round.result.matchDetail
              }
            : null,
          mixer: round.phase === "main_guess_open" && round.card?.mixer === true,
          parts: round.card?.mixer ? mixerParts(session) : {},
          mix: session.mix,
          stems: songStems(session),
          plays: session.plays,
          table: isCardGame(session) ? publicTable(session) : null,
          song:
            resolved && round.card
              ? {
                  title: round.card.title ?? "",
                  artist: round.card.artist ?? "",
                  year: round.card.year,
                  albumName: round.card.albumName,
                  artworkUrl: round.card.artworkUrl
                }
              : null
        }
      : null
  }
}

/** What was typed stays on the TV until the card is turned over: it may well be the right answer. */
function publicTable(session: TvSession): PublicTable {
  const { answer, bets, passed, outcome } = session.table
  return {
    answer: answer ? { slot: answer.slot, year: answer.year } : null,
    bets,
    passed,
    waitingFor: waitingFor(session),
    outcome
  }
}
