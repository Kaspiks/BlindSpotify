import { describe, expect, it } from "vitest"
import type { CardPayload, Player } from "../domain/types"
import type { TvIntent } from "./protocol"
import { CARDS, DRUM_BREAK_MS, dealHand, originalMix, partLevel, stemLevel, type CardId, type Stem } from "./cards"
import { isNewerState } from "./protocol"
import {
  TV_ACTOR,
  applyIntent,
  audibleMix,
  canRemovePlayer,
  captainId,
  createTvSession,
  startSong,
  syncPlayers,
  tick,
  toPublicState,
  type TvSession
} from "./engine"

const player = (id: string, extra: Partial<Player> = {}): Player => ({
  id,
  displayName: id,
  isHost: false,
  isConnected: true,
  presence: "remote",
  score: 0,
  ...extra
})

const song: CardPayload = {
  cardId: "track:7",
  songId: "7",
  title: "Africa",
  artist: "Toto",
  year: 1982,
  deezerPreviewUrl: "/q/secret-token/preview_stream",
  artworkUrl: "https://img.test/toto-iv.jpg"
}

const meta = { tvId: "a", tvStartedAt: 1, seq: 1, hasPlaylist: true, online: new Set(["p_1"]) }

function act(s: TvSession, intent: TvIntent, actor: string, now = 0): TvSession {
  const out = applyIntent(s, intent, actor, now)
  if (!out.ok) throw new Error(out.reason)
  return out.session
}

function lobby(...ids: string[]): TvSession {
  return syncPlayers(createTvSession("ABC123", "1"), ids.map((id) => player(id)))
}

function playing(...ids: string[]): TvSession {
  const out = startSong(act(lobby(...ids), { kind: "start_game" }, TV_ACTOR), song, 0)
  if (!out.ok) throw new Error(out.reason)
  return out.session
}

describe("captain", () => {
  it("is the first to join, unless the room's host plays too", () => {
    expect(captainId(lobby("p_10", "p_9").room.players)).toBe("p_9")
    expect(captainId([player("p_1"), player("p_2", { isHost: true })])).toBe("p_2")
    expect(captainId([])).toBeNull()
  })

  it("is the only player who can start the game", () => {
    const s = lobby("p_1", "p_2")
    expect(applyIntent(s, { kind: "start_game" }, "p_2", 0)).toEqual({ ok: false, reason: "not_captain" })
    expect(act(s, { kind: "start_game" }, "p_1").room.status).toBe("in_round")
    expect(act(s, { kind: "start_game" }, TV_ACTOR).room.status).toBe("in_round")
  })
})

describe("a round", () => {
  it.each(["classic", "year", "timeline"] as const)("uses the listening limit for %s without revealing the song", (mode) => {
    const s = act(lobby("p_1", "p_2"), { kind: "set_mode", mode }, "p_1")
    const waiting = act(s, { kind: "start_game" }, TV_ACTOR)
    const result = startSong(waiting, { ...song, listenSeconds: 180 }, 1000)
    if (!result.ok) throw new Error(result.reason)
    expect(result.session.game.phaseDeadlineAt).toBe(181000)
    const state = toPublicState(result.session, meta, 11000)
    expect(state.round).toMatchObject({ remainingMs: 170000, limitSeconds: 180, song: null })
    expect(JSON.stringify(state)).not.toContain("secret-token")
  })

  it("starts the clock only when the song starts", () => {
    const waiting = act(lobby("p_1", "p_2"), { kind: "start_game" }, TV_ACTOR)
    expect(waiting.game.currentRound?.phase).toBe("loading_track")
    expect(waiting.game.phaseDeadlineAt).toBeNull()

    const s = playing("p_1", "p_2")
    expect(s.game.phaseDeadlineAt).toBe(45_000)
    expect(s.playedTrackIds).toEqual(["7"])
  })

  it("takes a guess from the active player only", () => {
    const s = playing("p_1", "p_2")
    expect(applyIntent(s, { kind: "submit_guess", text: "Africa" }, "p_2", 1).ok).toBe(false)
    const done = act(s, { kind: "submit_guess", text: "Africa" }, "p_1", 1)
    expect(done.room.status).toBe("round_result")
    expect(done.room.players[0]!.score).toBe(2)
  })

  it("opens a steal when time runs out, then shows the answer", () => {
    const s = playing("p_1", "p_2")
    expect(tick(s, 44_999)).toBe(s)
    const steal = tick(s, 45_000)
    expect(steal.game.currentRound?.phase).toBe("steal_open")
    expect(tick(steal, 65_000).room.status).toBe("round_result")
  })

  it("lets another player steal, but nobody from outside the game", () => {
    const steal = tick(playing("p_1", "p_2"), 45_000)
    expect(applyIntent(steal, { kind: "claim_steal" }, "p_99", 45_001).ok).toBe(false)
    const claimed = act(steal, { kind: "claim_steal" }, "p_2", 45_001)
    const done = act(claimed, { kind: "submit_steal", text: "Toto" }, "p_2", 45_002)
    expect(done.game.currentRound?.result?.kind).toBe("steal_correct")
  })

  it("skips the steal phase for a single player", () => {
    const wrong = act(playing("p_1"), { kind: "submit_guess", text: "Bohemian Rhapsody" }, "p_1", 1)
    expect(wrong.room.status).toBe("round_result")
    expect(tick(playing("p_1"), 45_000).room.status).toBe("round_result")
  })

  it("cannot be ended halfway", () => {
    expect(applyIntent(playing("p_1", "p_2"), { kind: "finish_game" }, TV_ACTOR, 1).ok).toBe(false)
  })
})

describe("players joining and leaving", () => {
  it("keeps scores and adds latecomers to the end of the turn order", () => {
    const s = act(playing("p_1", "p_2"), { kind: "submit_guess", text: "Africa" }, "p_1", 1)
    const next = syncPlayers(s, [player("p_3"), player("p_1"), player("p_2")])
    expect(next.game.turnOrder).toEqual(["p_1", "p_2", "p_3"])
    expect(next.room.players.map((p) => p.score)).toEqual([2, 0, 0])
  })

  it("does not skip anyone when an earlier player leaves", () => {
    // p_1 has just played and leaves; p_2 is next.
    const s = act(playing("p_1", "p_2", "p_3"), { kind: "submit_guess", text: "Africa" }, "p_1", 1)
    const without = syncPlayers(s, [player("p_2"), player("p_3")])
    const next = act(without, { kind: "next_round" }, TV_ACTOR, 2)
    expect(next.game.currentRound?.activePlayerId).toBe("p_2")
  })

  it("allows removing a player between rounds only", () => {
    expect(canRemovePlayer(lobby("p_1", "p_2"), "p_1")).toBe(true)
    expect(canRemovePlayer(lobby("p_1", "p_2"), "p_2")).toBe(false)
    expect(canRemovePlayer(playing("p_1", "p_2"), TV_ACTOR)).toBe(false)
  })

  it("starts over with clean scores but remembers the songs", () => {
    const won = act(playing("p_1", "p_2"), { kind: "submit_guess", text: "Africa" }, "p_1", 1)
    const over = act(won, { kind: "finish_game" }, TV_ACTOR)
    const again = act(over, { kind: "play_again" }, "p_1")
    expect(again.room.status).toBe("lobby")
    expect(again.room.players.every((p) => p.score === 0)).toBe(true)
    expect(again.playedTrackIds).toEqual(["7"])
  })
})

describe("toPublicState", () => {
  it("holds nothing about the song until the round is resolved", () => {
    const s = playing("p_1", "p_2")
    const during = JSON.stringify([toPublicState(s, meta, 1), toPublicState(tick(s, 45_000), meta, 45_001)])
    for (const secret of ["Africa", "Toto", "1982", "secret-token", "toto-iv", "track:7"]) {
      expect(during).not.toContain(secret)
    }
    const after = toPublicState(act(s, { kind: "submit_guess", text: "Africa" }, "p_1", 1), meta, 2)
    expect(after.round?.song).toMatchObject({ title: "Africa", artist: "Toto", year: 1982 })
    expect(JSON.stringify(after)).not.toContain("secret-token")
  })

  it("sends time left, not the TV's clock", () => {
    expect(toPublicState(playing("p_1"), meta, 15_000).round?.remainingMs).toBe(30_000)
  })
})

describe("isNewerState", () => {
  it("drops late messages and follows the screen opened last", () => {
    const base = toPublicState(lobby("p_1"), { ...meta, seq: 5 }, 0)
    expect(isNewerState(null, base)).toBe(true)
    expect(isNewerState(base, { ...base, seq: 4 })).toBe(false)
    expect(isNewerState(base, { ...base, seq: 6 })).toBe(true)
    expect(isNewerState(base, { ...base, tvId: "b", tvStartedAt: 2, seq: 1 })).toBe(true)
    expect(isNewerState(base, { ...base, tvId: "b", tvStartedAt: 0, seq: 9 })).toBe(false)
  })
})

describe("action cards", () => {
  const split: CardPayload = {
    ...song,
    layers: ["drums", "bass", "vocals"].map((name) => ({ name, url: `/q/secret-token/layers/${name}` }))
  }
  /** p_1 is guessing; both players hold exactly these cards. */
  function table(cards: CardId[], card = split): TvSession {
    const started = act(syncPlayers(createTvSession("ABC123", "1", true), [player("p_1"), player("p_2")]), { kind: "start_game" }, TV_ACTOR)
    const out = startSong(started, card, 0)
    if (!out.ok) throw new Error(out.reason)
    const hand = cards.map((id) => ({ id, used: false }))
    return { ...out.session, hands: { p_1: hand, p_2: hand } }
  }
  const play = (s: TvSession, card: CardId, actor: string, stem?: Stem) => applyIntent(s, { kind: "play_card", card, stem }, actor, 0)

  const separated = { ...split, mixer: true, layers: [
    { name: "drums", part: "kick", url: "/private/kick" },
    { name: "drums", part: "snare", url: "/private/snare" },
    { name: "melody", part: "piano", url: "/private/piano" },
    { name: "melody", part: "other", url: "/private/other" },
    { name: "vocals", part: "vocals", url: "/private/lead" },
    { name: "vocals", part: "backing_vocals", url: "/private/backing" }
  ] }
  const action = { kind: "play_card", round: 1 } as const

  it("offers role-specific cards and blocks the old free mixer", () => {
    const s = table([], separated)
    const state = toPublicState(s, meta, 1)
    expect(state.players[0]!.cards.map((c) => c.id)).toEqual(["original_mix", "add_stem"])
    const tricks = state.players[1]!.cards
    expect(tricks.every((c) => CARDS[c.id].kind === "trick")).toBe(true)
    expect(tricks.map((c) => c.id)).toEqual(expect.arrayContaining(["remove_stem", "instrumental", "drums_only", "drums_boost"]))
    expect(JSON.stringify(state)).not.toContain("/private")
    expect(applyIntent(s, { kind: "mix", command: "mute" } as unknown as TvIntent, "p_2", 1).ok).toBe(false)
    expect(applyIntent(s, { ...action, card: "instrumental" }, "p_1", 1).ok).toBe(false)
    expect(applyIntent(s, { ...action, card: "instrumental" }, "stranger", 1).ok).toBe(false)
    expect(applyIntent(s, { ...action, round: 3, card: "instrumental" }, "p_2", 1).ok).toBe(false)
  })

  it("removes keys including other and both vocal tracks for Instrumental, then restores one or all", () => {
    const s = act(table([], separated), { ...action, card: "instrumental" }, "p_2")
    expect(partLevel("melody", "other", s.mix)).toBe(0)
    expect(partLevel("melody", "piano", s.mix)).toBe(0)
    expect(partLevel("vocals", "backing_vocals", s.mix)).toBe(0)
    expect(partLevel("vocals", "vocals", s.mix)).toBe(0)
    expect(stemLevel("drums", s.mix)).toBe(1)
    const add = { ...action, card: "add_stem", stem: "vocals" } as const
    expect(applyIntent(s, add, "p_2", 1).ok).toBe(false)
    expect(applyIntent(s, { ...action, card: "original_mix" }, "p_2", 1).ok).toBe(false)
    const lead = act(s, { ...add, part: "vocals" }, "p_1")
    expect(partLevel("vocals", "vocals", lead.mix)).toBe(1)
    expect(partLevel("vocals", "backing_vocals", lead.mix)).toBe(0)
    expect(stemLevel("melody", lead.mix)).toBe(0)
    expect(applyIntent(lead, { ...action, card: "original_mix" }, "p_1", 1).ok).toBe(false)
    expect(act(s, { ...action, card: "original_mix" }, "p_1").mix).toEqual(originalMix())
    expect(applyIntent(s, add, "p_1", 1).ok).toBe(false)
    const keys = act(s, { ...add, stem: "melody", part: "piano" }, "p_1")
    expect(partLevel("melody", "piano", keys.mix)).toBe(1)
    expect(partLevel("melody", "other", keys.mix)).toBe(0)
    expect(stemLevel("vocals", keys.mix)).toBe(0)
  })

  it("allows one chosen mute per opponent, validates each part and protects the final sound", () => {
    const s = syncPlayers(table([], separated), ["p_1", "p_2", "p_3", "p_4"].map((id) => player(id)))
    const mute = { ...action, card: "remove_stem", stem: "drums", part: "kick" } as const
    expect(applyIntent(s, mute, "p_1", 1).ok).toBe(false)
    expect(applyIntent(s, { ...mute, part: undefined }, "p_2", 1).ok).toBe(false)
    expect(applyIntent(s, { ...mute, part: "other" }, "p_2", 1).ok).toBe(false)
    const out = act(s, mute, "p_2")
    expect(partLevel("drums", "kick", out.mix)).toBe(0)
    expect(partLevel("drums", "snare", out.mix)).toBe(1)
    expect(applyIntent(out, { ...mute, part: "snare" }, "p_2", 1).ok).toBe(false)
    expect(applyIntent(out, mute, "p_3", 1).ok).toBe(false)
    const solo = act(out, { ...action, card: "drums_only" }, "p_3")
    expect(applyIntent(solo, { ...mute, part: "snare" }, "p_4", 1).ok).toBe(false)
    const back = act(out, { ...mute, card: "add_stem" }, "p_1")
    expect(partLevel("drums", "kick", back.mix)).toBe(1)
  })

  it("limits opponent speed and focus amounts to the played card", () => {
    const s = table([], separated)
    const boost = { ...action, card: "drums_boost", amount: 175 } as const
    expect(stemLevel("drums", act(s, boost, "p_2").mix)).toBe(1.75)
    expect(act(s, { ...action, card: "speed_up", amount: 125 }, "p_2").mix.rate).toBe(1.25)
    expect(applyIntent(s, { ...boost, amount: 500 }, "p_2", 1).ok).toBe(false)
    expect(applyIntent(s, { ...boost, card: "slow_down" }, "p_2", 1).ok).toBe(false)
    expect(applyIntent(s, { ...boost, card: "instrumental" }, "p_2", 1).ok).toBe(false)
    expect(applyIntent(s, { ...action, card: "bass_only" }, "p_2", 1).ok).toBe(false)
  })

  it("deals two tricks and two helps, without stem cards when no song is split", () => {
    for (const hasStems of [true, false]) {
      for (let i = 0; i < 50; i += 1) {
        const hand = dealHand(hasStems, Math.random).map((c) => CARDS[c.id])
        expect(hand.filter((c) => c.kind === "trick")).toHaveLength(2)
        expect(hand.filter((c) => c.kind === "help")).toHaveLength(2)
        expect(new Set(hand).size).toBe(4)
        if (!hasStems) expect(hand.some((c) => c.needsStems)).toBe(false)
      }
    }
  })

  it("lets a rival take a stem out and the guesser bring it back", () => {
    const out = act(table(["remove_stem", "add_stem"]), { kind: "play_card", card: "remove_stem", stem: "vocals" }, "p_2")
    expect(out.mix.removed).toEqual(["vocals"])
    expect(out.plays).toEqual([{ playerId: "p_2", card: "remove_stem", stem: "vocals" }])
    const back = act(out, { kind: "play_card", card: "add_stem", stem: "vocals" }, "p_1")
    expect(back.mix.removed).toEqual([])
  })

  it("refuses cards on the wrong turn, twice in a round, not in hand, or without a stem", () => {
    const s = table(["speed_up", "remove_stem", "original_mix"])
    expect(play(s, "speed_up", "p_1").ok).toBe(false)
    expect(play(s, "original_mix", "p_2").ok).toBe(false)
    expect(play(s, "muffle", "p_2").ok).toBe(false)
    expect(play(s, "remove_stem", "p_2").ok).toBe(false)
    expect(play(s, "remove_stem", "p_2", "guitar").ok).toBe(false)
    const once = act(s, { kind: "play_card", card: "speed_up" }, "p_2")
    expect(play(once, "remove_stem", "p_2", "bass").ok).toBe(false)
  })

  it("never leaves silence", () => {
    const s = table(["instrumental", "remove_stem", "drum_break"])
    const almost = { ...s, mix: { ...originalMix(), removed: ["drums", "bass"] as Stem[] } }
    expect(play(almost, "instrumental", "p_2").ok).toBe(false)
    expect(play(almost, "remove_stem", "p_2", "vocals").ok).toBe(false)
    const drumsOnly = { ...s, mix: { ...originalMix(), removed: ["vocals", "bass"] as Stem[] } }
    expect(play(drumsOnly, "drum_break", "p_2").ok).toBe(false)
  })

  it("brings the drums back after a drum break", () => {
    const s = act(table(["drum_break"]), { kind: "play_card", card: "drum_break" }, "p_2")
    expect(stemLevel("drums", s.mix)).toBe(0)
    expect(stemLevel("drums", tick(s, DRUM_BREAK_MS - 1).mix)).toBe(0)
    expect(stemLevel("drums", tick(s, DRUM_BREAK_MS).mix)).toBe(1)
  })

  it("swaps the song for a new one with a full clock and the original mix", () => {
    const fast = act(table(["speed_up", "swap_song"]), { kind: "play_card", card: "speed_up" }, "p_2")
    const s = act(fast, { kind: "play_card", card: "swap_song" }, "p_1", 30_000)
    expect(s.game.currentRound).toMatchObject({ phase: "loading_track", card: null, activePlayerId: "p_1" })
    expect(s.mix).toEqual(originalMix())
    expect(tick(s, 999_999)).toBe(s)
    const out = startSong(s, { ...split, cardId: "track:8", songId: "8" }, 40_000)
    if (!out.ok) throw new Error(out.reason)
    expect(out.session.game.phaseDeadlineAt).toBe(85_000)
    expect(out.session.playedTrackIds).toEqual(["7", "8"])
  })

  it("plays the original mix once the answer is out, and starts the next round with it", () => {
    const fast = act(table(["speed_up"]), { kind: "play_card", card: "speed_up" }, "p_2")
    expect(audibleMix(fast).rate).toBeGreaterThan(1)
    const solved = act(fast, { kind: "submit_guess", text: "Africa" }, "p_1")
    expect(audibleMix(solved)).toEqual(originalMix())
    const next = act(solved, { kind: "next_round" }, TV_ACTOR)
    expect(next.mix).toEqual(originalMix())
    expect(next.plays).toEqual([])
    // p_2 is up now, so their used card has been replaced.
    expect(next.hands.p_2!.some((c) => c.used)).toBe(false)
  })

  it("tells phones which stems there are, but nothing that names the song", () => {
    const state = toPublicState(table(["remove_stem"]), meta, 0)
    expect(state.round?.stems).toEqual(["drums", "bass", "vocals"])
    expect(JSON.stringify(state)).not.toMatch(/Africa|Toto|1982|secret-token|toto-iv/)
  })

  it("gives someone who joins mid-game a hand", () => {
    const s = syncPlayers(table(["speed_up"]), [player("p_1"), player("p_2"), player("p_3")])
    expect(s.hands.p_3).toHaveLength(4)
    expect(s.hands.p_1).toHaveLength(1)
  })
})
