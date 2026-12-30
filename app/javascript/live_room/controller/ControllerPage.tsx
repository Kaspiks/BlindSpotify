import { useEffect, useRef, type ReactNode } from "react"
import { ordinal, placeOf, Standings } from "../features/live-room/components/Standings"
import { TimeSlats, clock } from "../features/live-room/components/TimeSlats"
import { useSecondsLeft } from "../tv/hooks"
import type { PublicPlayer, PublicRound } from "../tv/protocol"
import { ANSWER_SEC, CHALLENGE_SEC } from "../tv/table"
import { Blind } from "../ui/Blind"
import { Cover } from "../ui/Cover"
import { SlatWipe, buzz, useCountUp, usePhaseChange, usePressFeedback, useSlatBurst, type Buzz, type Tone } from "../fx"
import { Icon } from "../ui/Icon"
import { Token } from "../ui/Token"
import { SlatLoader } from "../ui/SlatLoader"
import { ActionCards } from "./ActionCards"
import { CardGame, viewInCardGame } from "./CardGame"
import { Buddy, type Mood } from "./Buddy"
import { GuessForm } from "./GuessForm"
import { Springs } from "./gestures"
import { ModePicker } from "./ModePicker"
import { Dock, EveryoneElse, LastPlay, Plain, Say, type Send } from "./parts"
import { Scene } from "./Scene"
import { StateTitle } from "./StateTitle"
import { StealKey } from "./StealTarget"
import { useController, type ReceivedState } from "./useController"

export type ControllerPageProps = {
  code: string
  token: string
  cableUrl: string
  selfId: string
  joinUrl: string
  /** Set for the room's host, who may open the TV screen. */
  tvUrl: string
}

/** What colour the stage is lit in. `ink` is the normal stage with all five colours. */
type Light = Extract<Tone, "ink" | "daylight" | "drums" | "bass" | "guitar" | "vocals">

/** Everything the phone can be showing. Also `data-phase` on the page, for styles and motion. */
type View =
  | "connecting"
  | "no_tv"
  | "joining"
  | "left"
  | "lobby"
  | "get_ready"
  | "my_turn"
  | "their_turn"
  | "missed"
  | "steal_open"
  | "my_steal"
  | "their_steal"
  /** Card games: my choice is made, the others may challenge it. */
  | "locked"
  /** Card games: I may say that a rival is wrong. */
  | "challenge"
  | "watching"
  | "won"
  | "result"
  | "winner"
  | "finished"

/** The stage, the call plate and the main button take this colour, so a state reads from across the room. */
const LIGHT: Record<View, Light> = {
  connecting: "ink",
  no_tv: "ink",
  joining: "ink",
  left: "ink",
  lobby: "ink",
  get_ready: "ink",
  my_turn: "bass",
  their_turn: "ink",
  missed: "ink",
  steal_open: "drums",
  my_steal: "drums",
  their_steal: "ink",
  locked: "ink",
  challenge: "drums",
  watching: "ink",
  won: "guitar",
  result: "daylight",
  winner: "vocals",
  finished: "ink"
}

/** How the player's own character feels about it. */
const MOOD: Record<View, Mood> = {
  connecting: "idle",
  no_tv: "idle",
  joining: "idle",
  left: "sad",
  lobby: "idle",
  get_ready: "listening",
  my_turn: "guessing",
  their_turn: "listening",
  missed: "sad",
  steal_open: "stealing",
  my_steal: "stealing",
  their_steal: "listening",
  locked: "listening",
  challenge: "stealing",
  watching: "listening",
  won: "happy",
  result: "sad",
  winner: "winner",
  finished: "happy"
}

/** Moments worth a look at a phone that lies on the table. */
const BUZZ: Partial<Record<View, Buzz>> = { my_turn: "turn", steal_open: "steal", my_steal: "turn", challenge: "steal", won: "correct", winner: "correct", missed: "wrong" }

/** Points; in the card games cards, and tokens between players with as many. */
const rankOf = (state: ReceivedState, p: PublicPlayer) => (state.mode === "classic" ? p.score : p.score * 100 + p.tokens)
const ranked = (state: ReceivedState) => state.players.map((p) => ({ score: rankOf(state, p) }))

function viewOf(state: ReceivedState | null, me: PublicPlayer | undefined, tvOnline: boolean | null, wasListed: boolean): View {
  if (tvOnline == null) return "connecting"
  if (!tvOnline) return "no_tv"
  if (!state || !me) return wasListed ? "left" : "joining"
  if (state.status === "lobby") return "lobby"
  if (state.status === "finished") return me.score > 0 && placeOf(rankOf(state, me), ranked(state)) === 1 ? "winner" : "finished"
  const round = state.round
  if (!round) return "get_ready"
  if (round.table) return viewInCardGame(round, me)
  const myTurn = round.activePlayerId === me.id
  switch (round.phase) {
    case "resolved":
      return round.result?.winnerPlayerId === me.id ? "won" : "result"
    case "steal_locked":
      return round.stealPlayerId === me.id ? "my_steal" : "their_steal"
    case "steal_open":
      return myTurn ? "missed" : "steal_open"
    default:
      return myTurn ? "my_turn" : "their_turn"
  }
}

export function ControllerPage({ code, token, cableUrl, selfId, joinUrl, tvUrl }: ControllerPageProps) {
  const { state, tvOnline, send } = useController({ code, token, cableUrl })
  const me = state?.players.find((p) => p.id === selfId)
  const wasListed = useRef(false)
  if (me) wasListed.current = true
  const view = viewOf(state, me, tvOnline, wasListed.current)

  usePressFeedback()
  usePhaseChange(view, (_, next) => {
    const kind = BUZZ[next]
    if (kind) buzz(kind)
  })

  return (
    <Springs>
    <div className="phone night" data-phase={view} data-light={LIGHT[view]} data-loading={state?.round?.phase === "loading_track" || undefined}>
      <Scene />
      <Headrail code={code} state={tvOnline ? state : null} me={me} mood={MOOD[view]} />
      <main className="phone-main" key={`${view}-${state?.round?.number ?? 0}`}>
        {view === "connecting" ? (
          <Plain title="Finding the TV">
            <SlatLoader label="Connecting" />
          </Plain>
        ) : view === "joining" ? (
          <Plain title="Taking your seat">
            <SlatLoader label="Joining" />
          </Plain>
        ) : view === "no_tv" ? (
          <Plain title="The TV is not here" text="Open this room on the big screen. This phone joins in by itself.">
            {tvUrl ? (
              <Dock>
                <a href={tvUrl} className="btn btn-quiet btn-lg btn-block">
                  <Icon name="device-tv" className="h-5 w-5" />
                  Use this device as the TV
                </a>
              </Dock>
            ) : null}
          </Plain>
        ) : !state || !me ? (
          <Plain title="You left this game" text="Your seat is free. The same code gets you back in.">
            <Dock>
              <a href={joinUrl} className="btn btn-primary btn-lg btn-block">
                Join again
              </a>
            </Dock>
          </Plain>
        ) : (
          <Game view={view} state={state} me={me} send={send} />
        )}
      </main>
      <SlatWipe on={LIGHT[view]} tone={LIGHT[view]} />
    </div>
    </Springs>
  )
}

/** The rail the blind hangs from: the TV this phone plays on, whose turn it is, the time and the player's score. */
function Headrail({ code, state, me, mood }: { code: string; state: ReceivedState | null; me: PublicPlayer | undefined; mood: Mood }) {
  const seconds = useSecondsLeft(state?.deadline ?? null)
  const round = state?.status === "in_round" ? state.round : null
  const urgent = seconds != null && seconds <= 10
  const score = useCountUp(me?.score ?? 0)
  const upId = round?.phase === "steal_locked" ? round.stealPlayerId : round?.activePlayerId
  const forCards = !!state && state.mode !== "classic"
  const unit = forCards ? "card" : "point"
  const up = !round
    ? me?.name
    : round.phase === "steal_open"
      ? forCards
        ? "Challenge"
        : "Steal it"
      : upId === me?.id
        ? "Your turn"
        : (state?.players.find((p) => p.id === upId)?.name ?? "Player")

  return (
    <header className="night headrail" data-urgent={urgent || undefined}>
      <div className="headrail-row">
        <span className="headrail-face">{me ? <Buddy player={me} mood={mood} /> : <Icon name="device-tv" className="h-7 w-7" />}</span>
        <div className="min-w-0 flex-1">
          <p className="small truncate text-fg-soft">
            {round ? `Round ${round.number}` : `TV ${code}`}
          </p>
          <p className="truncate font-bold" aria-live="polite">
            {up ?? "Connecting"}
          </p>
        </div>
        {seconds != null ? (
          <p role="timer" className="headrail-time">
            <span key={urgent ? seconds : "calm"} className={urgent ? "beat" : undefined}>
              {clock(seconds)}
            </span>
          </p>
        ) : null}
        {me && forCards && state.status !== "lobby" ? <Token count={me.tokens} className="headrail-tokens" /> : null}
        {me ? (
          <p className="headrail-score" data-score={me.score}>
            <span aria-hidden="true" key={me.score} className="fx-flip">
              {score}
            </span>
            <span className="sr-only">{me.score}</span>
            <span className="small font-sans font-medium">{me.score === 1 ? unit : `${unit}s`}</span>
          </p>
        ) : null}
      </div>
      <TimeSlats
        seconds={seconds}
        phaseKey={round ? `${round.number}-${round.phase}` : ""}
        total={round?.phase === "main_guess_open" ? round.limitSeconds ?? (forCards ? ANSWER_SEC : 45) : forCards ? CHALLENGE_SEC : 20}
      />
    </header>
  )
}

function Game({ view, state, me, send }: { view: View; state: ReceivedState; me: PublicPlayer; send: Send }) {
  const { round, players } = state
  const isCaptain = state.captainId === me.id
  const nameOf = (id: string | null | undefined) => players.find((p) => p.id === id)?.name ?? "Player"
  const captain = players.find((p) => p.id === state.captainId)?.name ?? "the host"

  if (view === "lobby") return <Lobby state={state} me={me} captain={captain} isCaptain={isCaptain} send={send} />
  if (view === "winner" || view === "finished") return <Finished state={state} me={me} captain={captain} isCaptain={isCaptain} send={send} />
  if (round?.table) return <CardGame state={state} round={round} table={round.table} me={me} captain={captain} isCaptain={isCaptain} send={send} />
  if (!round) return <Plain title="Get ready" text="The first song is on its way." who={me} mood="listening" />

  const playerOf = (id: string | null | undefined) => players.find((p) => p.id === id)
  const active = nameOf(round.activePlayerId)
  const lastWrong = round.wrongGuesses.at(-1)
  const scores = <Standings selfId={me.id} activeId={round.phase === "steal_locked" ? round.stealPlayerId : null} players={players.map((p) => ({ ...p, away: !p.online }))} />

  switch (view) {
    case "my_turn":
      return (
        <>
          <section className="guess-panel">
            <Say who={me} mood="guessing">
              <StateTitle>{round.phase === "main_guess_open" ? "What is it?" : "You're up"}</StateTitle>
            </Say>
            {round.phase === "main_guess_open" ? (
              <GuessForm button="Lock in guess" onSubmit={(text, year) => send({ kind: "submit_guess", text, year })} />
            ) : (
              <p className="body">The song is about to start.</p>
            )}
            <LastPlay round={round} me={me} nameOf={nameOf} />
          </section>
          <ActionCards round={round} me={me} send={send} />
        </>
      )
    case "their_turn":
      return (
        <>
          <section className="guess-panel">
            <Say who={playerOf(round.activePlayerId)} mood="guessing">
              <StateTitle>{active} is guessing</StateTitle>
              <p className="body text-fg-soft">
                {round.phase === "main_guess_open" ? `Know it? Keep quiet. If ${active} misses, you can steal.` : "The song is about to start."}
              </p>
            </Say>
            <LastPlay round={round} me={me} nameOf={nameOf} />
          </section>
          <ActionCards round={round} me={me} send={send} />
        </>
      )
    case "missed":
      return (
        <>
          <Say who={me} mood="sad" className="fx-refuse">
            <StateTitle className="title-xl">Not it</StateTitle>
            {lastWrong?.playerId === me.id ? <p className="body">You said “{lastWrong.text}”.</p> : <p className="body">Your time ran out.</p>}
            <p className="body text-fg-soft">Everyone else can steal the points now.</p>
          </Say>
          {scores}
        </>
      )
    case "steal_open":
      return <StealTarget me={me} wrong={lastWrong ? `${lastWrong.playerId === me.id ? "You" : nameOf(lastWrong.playerId)} said “${lastWrong.text}”` : `${active} ran out of time`} onSteal={() => send({ kind: "claim_steal" })} />
    case "my_steal":
      return (
        <section className="guess-panel">
          <Say who={me} mood="stealing">
            <StateTitle>Your steal</StateTitle>
            <p className="body">One guess. Make it count.</p>
          </Say>
          <GuessForm button="Lock in steal" onSubmit={(text, year) => send({ kind: "submit_steal", text, year })} />
        </section>
      )
    case "their_steal":
      return (
        <Plain
          title={`${nameOf(round.stealPlayerId)} is stealing`}
          who={playerOf(round.stealPlayerId)}
          mood="stealing"
          text={round.activePlayerId === me.id ? "Hope they miss." : "If they miss, you get another chance."}
        >
          {scores}
        </Plain>
      )
    default:
      return (
        <Result round={round} won={view === "won"} me={me} winner={playerOf(round.result?.winnerPlayerId) ?? null}>
          {isCaptain ? (
            <>
              <EveryoneElse players={players} selfId={me.id} send={send} />
              <Dock>
                <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => send({ kind: "next_round" })}>
                  Next round
                </button>
                <button type="button" className="btn btn-quiet btn-block" onClick={() => send({ kind: "finish_game" })}>
                  End game
                </button>
              </Dock>
            </>
          ) : (
            <>
              {scores}
              <p className="body phone-foot">{captain} starts the next round.</p>
            </>
          )}
        </Result>
      )
  }
}

function StealTarget({ me, wrong, onSteal }: { me: PublicPlayer; wrong: string; onSteal: () => void }) {
  return (
    <>
      <div className="phone-say steal-wrong">
        <StateTitle className="title-sm">{wrong}</StateTitle>
      </div>
      <StealKey me={me} onSteal={onSteal} />
    </>
  )
}

function Lobby({ state, me, captain, isCaptain, send }: { state: ReceivedState; me: PublicPlayer; captain: string; isCaptain: boolean; send: Send }) {
  return (
    <>
      <div className="phone-hero" data-kind="lobby">
        <Buddy player={me} mood="idle" className="phone-hero-buddy" />
      </div>
      <div className="phone-say-words">
        <StateTitle className="title-xl">You&rsquo;re in, {me.name}</StateTitle>
        <p className="body" role="status">
          {!state.hasPlaylist
            ? "This room has no playlist, so the game can't start. Make a new room and pick one."
            : isCaptain
              ? "Start when everyone is on the TV."
              : `${captain} starts the game.`}
        </p>
      </div>
      <ModePicker mode={state.mode} target={state.target} send={isCaptain ? send : undefined} />
      <EveryoneElse players={state.players} selfId={me.id} send={isCaptain ? send : undefined} open />
      {isCaptain ? (
        <Dock>
          <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!state.hasPlaylist} onClick={() => send({ kind: "start_game" })}>
            Start game
          </button>
        </Dock>
      ) : null}
    </>
  )
}

function Finished({ state, me, captain, isCaptain, send }: { state: ReceivedState; me: PublicPlayer; captain: string; isCaptain: boolean; send: Send }) {
  const forCards = state.mode !== "classic"
  const place = placeOf(rankOf(state, me), ranked(state))
  const tied = state.players.filter((p) => rankOf(state, p) === rankOf(state, me)).length > 1
  const won = place === 1 && me.score > 0
  const nobody = state.players.every((p) => p.score <= 0)
  const burst = useSlatBurst()
  useEffect(() => {
    if (won) burst({ pieces: 28, from: "bottom" })
  }, [won, burst])
  return (
    <>
      <div className="phone-hero" data-kind={won ? "winner" : "end"}>
        <Buddy player={me} mood={won ? "winner" : nobody ? "idle" : "happy"} className="phone-hero-buddy" />
      </div>
      <div className="phone-say-words">
        <StateTitle className="title-xl">{won ? (tied ? "You tied for first" : "You won!") : nobody ? `No ${forCards ? "cards" : "points"} this time` : `${ordinal(place)} place`}</StateTitle>
        <p className="body">
          {me.score} {forCards ? (me.score === 1 ? "card" : "cards") : me.score === 1 ? "point" : "points"}
          {forCards ? ` and ${me.tokens} ${me.tokens === 1 ? "token" : "tokens"}` : ""}
          {isCaptain ? "." : `. ${captain} can start another game.`}
        </p>
      </div>
      <Standings
        final
        unit={forCards ? "cards" : "points"}
        selfId={me.id}
        players={state.players.map((p) => ({ id: p.id, name: p.name, score: p.score, rank: rankOf(state, p), note: forCards ? `${p.tokens} ${p.tokens === 1 ? "token" : "tokens"}` : undefined }))}
      />
      {isCaptain ? (
        <Dock>
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => send({ kind: "play_again" })}>
            Play again
          </button>
        </Dock>
      ) : null}
    </>
  )
}

function Result({ round, won, me, winner, children }: { round: PublicRound; won: boolean; me: PublicPlayer; winner: PublicPlayer | null; children: ReactNode }) {
  const { result, song } = round
  const stole = result?.kind === "steal_correct"
  const detail = result?.matchDetail
  const got = detail
    ? [detail.titleMatched && "title", detail.artistMatched && "artist", detail.yearMatched && "year"].filter(Boolean).join(" and ")
    : ""

  return (
    <>
      <div className="phone-say" role="status">
        <div className="phone-say-words">
        {won ? (
          <>
            <StateTitle className="points-won fx-accept">+{result?.points}</StateTitle>
            <p className="title-sm">
              {stole ? "Stolen" : "Got it"}
              {got ? `, ${got}` : ""}
            </p>
          </>
        ) : (
          <StateTitle>{winner ? `${winner.name} ${stole ? "stole it" : "got it"}, +${result?.points}` : "Nobody got it"}</StateTitle>
        )}
        </div>
        <Buddy player={winner ?? me} mood={winner ? "happy" : "sad"} className="phone-say-buddy" />
      </div>
      {song ? (
        <div className="answer">
          <Blind open className="answer-cover">
            <Cover url={song.artworkUrl} seed={song.title} className="h-full w-full" />
          </Blind>
          <div className="min-w-0">
            {song.year ? <p className="answer-year">{song.year}</p> : null}
            <p className="title-sm">{song.title}</p>
            <p className="body">{song.artist}</p>
          </div>
        </div>
      ) : null}
      {children}
    </>
  )
}
