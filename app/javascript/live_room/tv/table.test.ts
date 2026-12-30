import { describe, expect, it } from "vitest"
import type { CardPayload, Player } from "../domain/types"
import { isTitle } from "../lib/game/matching"
import { TV_ACTOR, applyIntent, createTvSession, dealCard, nextOwed, startSong, syncPlayers, tick, toPublicState, waitingFor, type TvSession } from "./engine"
import type { TvIntent } from "./protocol"
import { ANSWER_SEC, CHALLENGE_SEC, describeSlot, slotIsRight, type GameMode, type SongCard } from "./table"

const player = (id: string): Player => ({ id, displayName: id, isHost: false, isConnected: true, presence: "remote", score: 0 })
const track = (id: string, year?: number, title = `Song ${id}`): CardPayload => ({ cardId: `track:${id}`, songId: id, title, artist: "Somebody", year, deezerPreviewUrl: "/x" })
const africa = track("7", 1982, "Africa")

function act(s: TvSession, intent: TvIntent, actor: string, now = 0): TvSession {
  const out = applyIntent(s, intent, actor, now)
  if (!out.ok) throw new Error(out.reason)
  return out.session
}
const why = (s: TvSession, intent: TvIntent, actor: string) => {
  const out = applyIntent(s, intent, actor, 1)
  return out.ok ? "ok" : out.reason
}
function deal(s: TvSession, card: CardPayload): TvSession {
  const out = dealCard(s, card)
  if (!out.ok) throw new Error(out.reason)
  return out.session
}
const card = (year: number): SongCard => ({ id: `c${year}`, title: `T${year}`, artist: "A", year })

/** p_1 is up. In Timeline p_1 holds 1970 and 1990, the others one card each. */
function playing(mode: GameMode, ...ids: string[]): TvSession {
  let s = syncPlayers(createTvSession("ABC123", "1"), ids.map(player))
  s = act(act(s, { kind: "set_mode", mode, target: 5 }, "p_1"), { kind: "start_game" }, "p_1")
  let year = 1970
  while (nextOwed(s)) s = deal(s, track(`first-${year}`, year++))
  if (mode === "timeline") s = { ...s, timelines: { ...s.timelines, p_1: [card(1970), card(1990)] } }
  const out = startSong(s, africa, 0)
  if (!out.ok) throw new Error(out.reason)
  return out.session
}
const cards = (s: TvSession, id: string) => s.timelines[id]!.map((c) => c.year)
const outcome = (s: TvSession) => s.table.outcome!

describe("places in a timeline", () => {
  it("accepts either side of a song from the same year", () => {
    const row = [card(1980), card(1982), card(1990)]
    expect([0, 1, 2, 3].map((slot) => slotIsRight(row, slot, 1982))).toEqual([false, true, true, false])
    expect(slotIsRight([], 0, 1982)).toBe(true)
  })
  it("are described in words", () => {
    const row = [card(1980), card(1990)]
    expect([0, 1, 2].map((s) => describeSlot(row, s))).toEqual(["Before 1980", "Between 1980 and 1990", "After 1990"])
  })
})

describe("setting up", () => {
  it("only lets the captain choose the mode, in the lobby", () => {
    const s = syncPlayers(createTvSession("ABC123", "1"), [player("p_1"), player("p_2")])
    expect(why(s, { kind: "set_mode", mode: "year" }, "p_2")).toBe("not_captain")
    expect(act(s, { kind: "set_mode", mode: "nonsense" as GameMode }, "p_1").mode).toBe("classic")
    expect(why(playing("year", "p_1", "p_2"), { kind: "set_mode", mode: "classic" }, "p_1")).toBe("not_lobby")
  })
  it("gives everybody two tokens, and a first card in Timeline only", () => {
    const t = playing("timeline", "p_1", "p_2")
    expect(t.tokens).toEqual({ p_1: 2, p_2: 2 })
    expect(cards(t, "p_2")).toEqual([1971])
    expect(playing("year", "p_1", "p_2").timelines).toEqual({ p_1: [], p_2: [] })
  })
  it("seats somebody who joins late", () => {
    const s = syncPlayers(playing("timeline", "p_1", "p_2"), ["p_1", "p_2", "p_3"].map(player))
    expect(s.tokens.p_3).toBe(2)
    expect(nextOwed(s)).toBe("p_3")
  })
  it("refuses a song without a year", () => {
    const s = syncPlayers(createTvSession("ABC123", "1"), [player("p_1")])
    const started = act(act(s, { kind: "set_mode", mode: "year" }, "p_1"), { kind: "start_game" }, "p_1")
    expect(startSong(started, track("9"), 0)).toEqual({ ok: false, reason: "song_without_year" })
  })
  it("deals no free song swap", () => {
    const hands = Object.values(playing("timeline", "p_1", "p_2", "p_3").hands).flat()
    expect(hands.length).toBeGreaterThan(0)
    expect(hands.some((c) => c.id === "swap_song")).toBe(false)
  })
})

describe("Timeline", () => {
  it("awards the placement but no title token for Invincible instead of Invisible", () => {
    let s = playing("timeline", "p_1", "p_2")
    s.game.currentRound!.card = { ...africa, title: "Invisible [NCS Release] (1)" }
    s = act(s, { kind: "lock_in", slot: 1, text: "invincible" }, "p_1")
    s = act(s, { kind: "pass" }, "p_2")
    expect(outcome(s)).toMatchObject({ ownerRight: true, titleRight: false, tokensWon: 0 })
    expect(s.tokens.p_1).toBe(2)
    expect(isTitle("Invisible", "Invincible")).toBe(false)
    expect(isTitle("invisble", "Invisible [NCS Release] (1)")).toBe(true)
  })

  it("keeps the card when it is in the right place, and pays for the title and the year", () => {
    let s = playing("timeline", "p_1", "p_2")
    expect(s.game.phaseDeadlineAt).toBe(ANSWER_SEC * 1000)
    s = act(s, { kind: "lock_in", slot: 1, text: "africa", year: 1982 }, "p_1", 5)
    expect(waitingFor(s)).toEqual(["p_2"])
    s = act(s, { kind: "pass" }, "p_2", 6)
    expect(s.room.status).toBe("round_result")
    expect(cards(s, "p_1")).toEqual([1970, 1982, 1990])
    expect(outcome(s)).toMatchObject({ ownerRight: true, titleRight: true, yearRight: true, tokensWon: 2 })
    expect(s.tokens.p_1).toBe(4)
    expect(s.room.players[0]!.score).toBe(3)
  })
  it("gives the card to the challenger who is right, and takes the token of both", () => {
    let s = act(playing("timeline", "p_1", "p_2", "p_3"), { kind: "lock_in", slot: 2 }, "p_1", 5)
    s = act(s, { kind: "challenge", slot: 0 }, "p_2", 6)
    expect(why(s, { kind: "challenge", slot: 0 }, "p_3")).toBe("place_taken")
    expect(why(s, { kind: "challenge", slot: 2 }, "p_3")).toBe("place_taken")
    s = act(s, { kind: "challenge", slot: 1 }, "p_3", 7)
    expect(outcome(s).winnerPlayerId).toBe("p_3")
    expect(cards(s, "p_3")).toEqual([1972, 1982])
    expect(cards(s, "p_1")).toEqual([1970, 1990])
    expect(s.tokens).toEqual({ p_1: 2, p_2: 1, p_3: 1 })
  })
  it("lets nobody have it when all are wrong, and never charges for a refused place", () => {
    let s = act(playing("timeline", "p_1", "p_2"), { kind: "lock_in", slot: 2 }, "p_1", 5)
    expect(why(s, { kind: "challenge", slot: 9 }, "p_2")).toBe("place_taken")
    expect(s.tokens.p_2).toBe(2)
    s = act(s, { kind: "challenge", slot: 0 }, "p_2", 6)
    expect(outcome(s).winnerPlayerId).toBeNull()
  })
  it("uses the place under the finger when time runs out", () => {
    let s = act(playing("timeline", "p_1", "p_2"), { kind: "aim", slot: 1 }, "p_1", 5)
    s = tick(s, ANSWER_SEC * 1000)
    expect(s.table.answer?.slot).toBe(1)
    s = tick(s, (ANSWER_SEC + CHALLENGE_SEC) * 1000)
    expect(outcome(s).winnerPlayerId).toBe("p_1")
  })
  it("still lets others take it when the player had no answer", () => {
    const s = tick(playing("timeline", "p_1", "p_2"), ANSWER_SEC * 1000)
    expect(outcome(act(s, { kind: "challenge", slot: 1 }, "p_2", 61_000)).winnerPlayerId).toBe("p_2")
  })
  it("turns the card over at once when nobody can challenge", () => {
    const s = playing("timeline", "p_1", "p_2")
    const broke = { ...s, tokens: { p_1: 2, p_2: 0 } }
    expect(act(broke, { kind: "lock_in", slot: 1 }, "p_1", 5).room.status).toBe("round_result")
    expect(act(playing("timeline", "p_1"), { kind: "lock_in", slot: 1 }, "p_1", 5).room.status).toBe("round_result")
  })
  it("does not wait for a player who left", () => {
    const s = act(playing("timeline", "p_1", "p_2"), { kind: "lock_in", slot: 1 }, "p_1", 5)
    expect(tick(syncPlayers(s, [player("p_1")]), 6).room.status).toBe("round_result")
  })
})

describe("Name the year", () => {
  const guess = (year: number) => act(playing("year", "p_1", "p_2", "p_3"), { kind: "lock_in", year }, "p_1", 5)
  it("gives the card to the closest, and the player wins a tie", () => {
    let s = act(guess(1985), { kind: "challenge", year: 1983 }, "p_2", 6)
    expect(why(s, { kind: "challenge", year: 1985 }, "p_3")).toBe("place_taken")
    expect(outcome(act(s, { kind: "pass" }, "p_3", 7)).winnerPlayerId).toBe("p_2")
    s = act(guess(1981), { kind: "challenge", year: 1983 }, "p_2", 6)
    expect(outcome(act(s, { kind: "pass" }, "p_3", 7)).winnerPlayerId).toBe("p_1")
  })
  it("pays a token for the exact year, and gives nothing for a wild guess", () => {
    const pass = (s: TvSession) => act(act(s, { kind: "pass" }, "p_2", 6), { kind: "pass" }, "p_3", 7)
    expect(outcome(pass(guess(1982)))).toMatchObject({ winnerPlayerId: "p_1", yearRight: true, tokensWon: 1 })
    expect(outcome(pass(guess(1950))).winnerPlayerId).toBeNull()
  })
})

describe("tokens", () => {
  it("swap the song for one and buy a card for three", () => {
    const s = playing("timeline", "p_1", "p_2")
    const swapped = act(s, { kind: "swap_song" }, "p_1", 5)
    expect(swapped.game.currentRound?.phase).toBe("loading_track")
    expect(swapped.tokens.p_1).toBe(1)
    expect(why(s, { kind: "buy_card" }, "p_1")).toBe("not_enough_tokens")
    const bought = act({ ...s, tokens: { ...s.tokens, p_1: 3 } }, { kind: "buy_card" }, "p_1", 5)
    expect(cards(deal(bought, track("8", 1985)), "p_1")).toEqual([1970, 1985, 1990])
  })
  it("never move the places others are pointing at", () => {
    const s = act({ ...playing("timeline", "p_1", "p_2"), tokens: { p_1: 3, p_2: 2 } }, { kind: "buy_card" }, "p_1", 5)
    const locked = act(s, { kind: "lock_in", slot: 1 }, "p_1", 6)
    expect(nextOwed(locked)).toBeNull()
    expect(nextOwed(act(locked, { kind: "pass" }, "p_2", 7))).toBe("p_1")
  })
  it("stop at five", () => {
    const s = { ...playing("timeline", "p_1"), tokens: { p_1: 5 } }
    expect(act(s, { kind: "lock_in", slot: 1, text: "Africa", year: 1982 }, "p_1", 5).tokens.p_1).toBe(5)
  })
  it("cannot be spent out of turn", () => {
    const s = playing("timeline", "p_1", "p_2")
    for (const kind of ["swap_song", "buy_card"] as const) expect(why(s, { kind }, "p_2")).toBe("not_your_turn")
    expect(why(s, { kind: "challenge", slot: 0 }, "p_2")).toBe("cannot_challenge")
    expect(why(s, { kind: "submit_guess", text: "Africa" }, "p_1")).toBe("other_game_mode")
  })
})

describe("the end", () => {
  it("comes with the last card needed, and a new game starts clean", () => {
    let s = playing("timeline", "p_1", "p_2")
    s = { ...s, timelines: { ...s.timelines, p_1: [1950, 1960, 1970, 1990].map(card) } }
    s = act(act(s, { kind: "lock_in", slot: 3 }, "p_1", 5), { kind: "pass" }, "p_2", 6)
    s = act(s, { kind: "next_round" }, "p_1", 7)
    expect(s.room.status).toBe("finished")
    s = act(s, { kind: "play_again" }, TV_ACTOR, 8)
    expect(s).toMatchObject({ mode: "timeline", timelines: {}, tokens: {}, owed: [] })
  })
})

describe("what phones are told", () => {
  const seen = (s: TvSession) => JSON.stringify(toPublicState(s, { tvId: "a", tvStartedAt: 1, seq: 1, hasPlaylist: true, online: new Set() }, 0))
  it("holds neither the song nor what was typed until the card is turned over", () => {
    const s = playing("timeline", "p_1", "p_2")
    const locked = act(s, { kind: "lock_in", slot: 1, text: "Africa", year: 1982 }, "p_1", 5)
    for (const state of [s, locked]) {
      expect(seen(state)).not.toMatch(/africa/i)
      expect(seen(state)).not.toContain("1982")
      expect(seen(state)).not.toContain("track:7")
    }
    expect(seen(act(locked, { kind: "pass" }, "p_2", 6))).toMatch(/Africa/)
  })
})

describe("naming the title", () => {
  it("forgives typos and extra words on the record, not single letters", () => {
    expect(isTitle("bohemain rapsody", "Bohemian Rhapsody - Remastered 2011")).toBe(true)
    expect(isTitle("Dzimtene", "Dzimtenē")).toBe(true)
    expect(isTitle("Группа крови", "Группа крови")).toBe(true)
    expect(isTitle("a", "Africa")).toBe(false)
    expect(isTitle("the", "The Sound of Silence")).toBe(false)
    expect(isTitle("love", "Whole Lotta Love")).toBe(false)
  })
})
