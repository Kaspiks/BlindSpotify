import { create } from "zustand"
import type { CardPayload } from "../domain/types"
import { genId } from "../lib/game/initialState"
import { createActionCableRoomTransport } from "../lib/realtime/actionCableRoomTransport"
import { mapRailsPlayersToClient, type RailsRoomSnapshot } from "../lib/realtime/mapRailsSnapshot"
import {
  TV_ACTOR,
  applyIntent,
  audibleMix,
  canRemovePlayer,
  createTvSession,
  dealCard,
  isCardGame,
  nextOwed,
  startSong,
  syncPlayers,
  tick,
  toPublicState,
  type TvSession
} from "./engine"
import type { TvIntent, TvPublicState } from "./protocol"
import { TvAudio, type SongSound } from "./tvAudio"

const STORAGE_KEY = "live_room_tv_v3"
const TICK_MS = 250
/** Repeating the state heals lost messages and tells phones the TV is still there. */
const HEARTBEAT_MS = 5_000
const PHONE_TIMEOUT_MS = 25_000
const SONG_ATTEMPTS = 3
/** After the next song could not be fetched early. */
const PREPARE_AGAIN_MS = 15_000

export type TvConfig = {
  code: string
  roomId: string
  token: string
  cableUrl: string
  randomTrackUrl: string
  /** The playlist has songs split into stems. */
  hasStems: boolean
}

export type TvStore = {
  session: TvSession
  online: ReadonlySet<string>
  connected: boolean
  soundBlocked: boolean
  songError: string | null
  /** Another screen was opened for this room and took over. */
  replaced: boolean
}

type RandomTrack = {
  id: number
  title: string
  artist_name: string
  release_year?: number
  preview_url: string
  listen_seconds?: number
  mixer?: boolean
  album_cover_url?: string
  album_name?: string
  layers: { name: string; url: string; part?: string }[]
}

type Incoming =
  | { type: "tv_intent"; player_id: string; payload: TvIntent }
  | { type: "tv_state"; payload: TvPublicState }
  | { type?: undefined; state?: RailsRoomSnapshot }

function restoreSession(cfg: TvConfig): TvSession {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as TvSession | null
    if (saved?.room.code === cfg.code) return { ...saved, hasStems: cfg.hasStems }
  } catch {
    /* unreadable: start fresh */
  }
  return createTvSession(cfg.code, cfg.roomId, cfg.hasStems)
}

/** Runs the game on the TV: applies what phones ask for, keeps time, plays songs and tells phones the result. */
export function createTvRuntime(cfg: TvConfig) {
  const store = create<TvStore>()(() => ({
    session: restoreSession(cfg),
    online: new Set(),
    connected: false,
    soundBlocked: false,
    songError: null,
    replaced: false
  }))

  const tvId = genId("tv")
  const tvStartedAt = Date.now()
  let seq = 0
  let lastSentAt = 0
  let lastEventId = 0
  let loadingSong = false
  let dealing: Promise<void> | null = null
  /** The song after this one, downloaded early so that nobody waits for it. */
  let upcoming: { card: CardPayload; withYear: boolean; repeat: boolean } | null = null
  let prepareAfter = 0
  let disposed = false
  const lastSeen = new Map<string, number>()

  const audio = new TvAudio((soundBlocked) => store.setState({ soundBlocked }))
  const transport = createActionCableRoomTransport(cfg.cableUrl, {
    token: cfg.token,
    onConnected: () => {
      store.setState({ connected: true })
      publish()
    },
    onDisconnected: () => store.setState({ connected: false })
  })

  function publish(): void {
    seq += 1
    lastSentAt = Date.now()
    const { session, online } = store.getState()
    const payload = toPublicState(
      session,
      { tvId, tvStartedAt, seq, online, hasPlaylist: Boolean(cfg.randomTrackUrl) },
      lastSentAt
    )
    transport.sendRoomEvent({ type: "tv_state", payload })
  }

  function keep(session: TvSession): void {
    store.setState({ session })
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    } catch {
      /* storage full or off: only a page reload would notice */
    }
  }

  function commit(session: TvSession): void {
    const before = store.getState().session.game.currentRound?.id
    keep(session)
    const round = session.game.currentRound
    if (round?.id !== before || round?.phase === "loading_track") audio.stop()
    audio.applyMix(audibleMix(session))
    publish()
    if (round?.phase === "loading_track") void loadSong()
    else dealSoon()
  }

  /** Hands out cards from the pile: first cards, bought cards, and one for whoever joins late. */
  function dealCards(): Promise<void> {
    dealing ??= dealAll().finally(() => {
      dealing = null
    })
    return dealing
  }

  async function dealAll(): Promise<void> {
    while (!disposed && nextOwed(store.getState().session)) {
      const card = await fetchRandomTrack(upcoming ? [upcoming.card.songId!] : [])
      const out = dealCard(store.getState().session, card)
      if (!out.ok) return
      keep(out.session)
      publish()
    }
  }

  /** Between songs nobody waits for these, so a failure is only noted; the heartbeat tries again. */
  function dealSoon(): void {
    const { session } = store.getState()
    if (session.game.currentRound?.phase === "loading_track" || !nextOwed(session)) return
    dealCards().catch((e) => console.warn("[tv] could not deal a card", e))
  }

  async function fetchRandomTrack(skip: string[]): Promise<CardPayload> {
    const played = [...store.getState().session.playedTrackIds, ...skip].join(",")
    const withYear = isCardGame(store.getState().session) ? "&with_year=1" : ""
    const res = await fetch(`${cfg.randomTrackUrl}?played_ids=${played}${withYear}`, {
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    })
    if (!res.ok) throw new Error(`no song: HTTP ${res.status}`)
    const t = (await res.json()) as RandomTrack
    return {
      cardId: `track:${t.id}`,
      songId: String(t.id),
      title: t.title,
      artist: t.artist_name,
      year: t.release_year,
      albumName: t.album_name,
      artworkUrl: t.album_cover_url,
      deezerPreviewUrl: t.preview_url,
      listenSeconds: t.listen_seconds,
      mixer: t.mixer,
      layers: t.layers
    }
  }

  const soundOf = (card: CardPayload): SongSound => ({ url: card.deezerPreviewUrl!, layers: card.layers ?? [], seconds: card.listenSeconds })

  /** Between downloads, chooses the next song and starts to fetch it. In the lobby that is the first song. */
  function prepareNext(): void {
    const { session } = store.getState()
    const { room } = session
    if (!cfg.randomTrackUrl || !room.players.length || room.status === "finished") return
    if (loadingSong || dealing || !audio.settled || Date.now() < prepareAfter || (upcoming && stillFits(upcoming))) return
    prepareAfter = Date.now() + PREPARE_AGAIN_MS
    const withYear = isCardGame(session)
    fetchRandomTrack([])
      .then((card) => {
        if (disposed || loadingSong) return
        upcoming = { card, withYear, repeat: store.getState().session.playedTrackIds.includes(card.songId!) }
        audio.prepare(soundOf(card))
      })
      .catch((e) => console.warn("[tv] could not prepare the next song", e))
  }

  /** The way of playing may have changed since, or the song may have been dealt as a card. */
  function stillFits(next: NonNullable<typeof upcoming>): boolean {
    const { session } = store.getState()
    return next.withYear === isCardGame(session) && (next.repeat || !session.playedTrackIds.includes(next.card.songId!))
  }

  async function chooseSong(skip: string[]): Promise<CardPayload> {
    const next = upcoming
    upcoming = null
    prepareAfter = 0
    return next && !skip.length && stillFits(next) ? next.card : fetchRandomTrack(skip)
  }

  async function loadAudio(card: CardPayload, from = 0): Promise<CardPayload> {
    const song = soundOf(card)
    try {
      await audio.load(song, from)
      return card
    } catch (error) {
      if (!card.layers?.length) throw error
      // An unavailable part should not prevent the round from starting.
      await audio.load({ ...song, layers: [] }, from)
      return { ...card, layers: [], mixer: false }
    }
  }

  async function loadSong(): Promise<void> {
    if (loadingSong || disposed) return
    loadingSong = true
    store.setState({ songError: null })
    const skip: string[] = []
    try {
      for (let attempt = 1; ; attempt += 1) {
        try {
          await dealCards()
          const selected = await chooseSong(skip)
          skip.push(selected.songId!)
          const card = await loadAudio(selected)
          await audio.play(card.listenSeconds)
          if (disposed) return
          const out = startSong(store.getState().session, card, Date.now())
          if (out.ok) commit(out.session)
          return
        } catch (e) {
          console.warn("[tv] song attempt failed", attempt, e)
          if (attempt >= SONG_ATTEMPTS) throw e
        }
      }
    } catch {
      store.setState({ songError: "Couldn't load a song. Check the connection and try again." })
    } finally {
      loadingSong = false
    }
  }

  /** After a page reload in the middle of a round. */
  async function resumeSong(): Promise<void> {
    const { room, game } = store.getState().session
    const card = game.currentRound?.card
    if (room.status === "in_round" && game.currentRound?.phase === "loading_track") return loadSong()
    if (room.status !== "in_round" || !card?.deezerPreviewUrl) return
    try {
      audio.applyMix(audibleMix(store.getState().session))
      if (card.listenSeconds && game.currentRound?.phase !== "main_guess_open") return
      const playedFor = () => (card.listenSeconds && game.phaseStartedAt ? (Date.now() - game.phaseStartedAt) / 1000 : 0)
      const loaded = await loadAudio(card, playedFor())
      const current = store.getState().session
      const round = current.game.currentRound
      if (round?.card !== card || disposed) return
      if (loaded !== card) {
        commit({ ...current, game: { ...current.game, currentRound: { ...round, card: loaded } } })
      }
      const elapsed = playedFor()
      if (!card.listenSeconds || elapsed < card.listenSeconds) await audio.play(card.listenSeconds, Math.max(0, elapsed))
    } catch (e) {
      console.warn("[tv] could not resume the song", e)
    }
  }

  function handle(intent: TvIntent, actorId: string): void {
    const { session } = store.getState()
    if (intent.kind === "hello") return publish()
    if (intent.kind === "remove_player") {
      if (canRemovePlayer(session, actorId)) {
        transport.sendRoomEvent({ type: "remove_player", payload: { player_id: intent.player_id } })
      }
      return
    }
    if (intent.kind === "start_game" && !cfg.randomTrackUrl) return
    const out = applyIntent(session, intent, actorId, Date.now())
    // Sent many times while a finger drags. Only the TV shows it, so the phones need not hear about it.
    if (intent.kind === "aim") {
      if (out.ok) store.setState({ session: out.session })
      return
    }
    if (out.ok) commit(out.session)
    else publish() // the phone acted on something out of date: show it where the game is now
  }

  function markOnline(): void {
    const now = Date.now()
    const { online } = store.getState()
    const next = [...lastSeen].filter(([, at]) => now - at < PHONE_TIMEOUT_MS).map(([id]) => id)
    if (next.length === online.size && next.every((id) => online.has(id))) return
    store.setState({ online: new Set(next) })
  }

  function receive(msg: Incoming): void {
    if (disposed) return
    if (msg.type === "tv_intent") {
      lastSeen.set(msg.player_id, Date.now())
      markOnline()
      handle(msg.payload, msg.player_id)
    } else if (msg.type === "tv_state") {
      if (msg.payload.tvId !== tvId && msg.payload.tvStartedAt > tvStartedAt) {
        store.setState({ replaced: true })
        dispose()
      }
    } else if (msg.state) {
      const eventId = msg.state.last_event?.id ?? 0
      if (eventId < lastEventId) return
      lastEventId = eventId
      commit(syncPlayers(store.getState().session, mapRailsPlayersToClient(msg.state.players, "")))
    }
  }

  const unsubscribe = transport.subscribe(cfg.code, (msg) => receive(msg as Incoming))
  const timer = window.setInterval(() => {
    const { session } = store.getState()
    markOnline()
    prepareNext()
    const next = tick(session, Date.now())
    if (next !== session) commit(next)
    else if (Date.now() - lastSentAt >= HEARTBEAT_MS) {
      publish()
      dealSoon()
    }
  }, TICK_MS)
  void resumeSong()

  function dispose(): void {
    if (disposed) return
    disposed = true
    window.clearInterval(timer)
    audio.dispose()
    unsubscribe()
    transport.disconnect()
  }

  return {
    store,
    dispose,
    retrySong: () => void loadSong(),
    readLevels: (out: Float32Array) => audio.readLevels(out),
    /** A button pressed on the TV itself. */
    act: (intent: TvIntent) => handle(intent, TV_ACTOR)
  }
}

export type TvRuntime = ReturnType<typeof createTvRuntime>
