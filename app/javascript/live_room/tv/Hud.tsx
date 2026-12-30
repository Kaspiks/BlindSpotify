import { useEffect, useState, type CSSProperties } from "react"
import type { Player, Round } from "../domain/types"
import { sfx, useCountUp } from "../fx"
import { Icon, Token, type JammerMood } from "../ui"
import { CARD_HOME_MS, callOf } from "./CardGame"
import type { TvSession } from "./engine"
import { useSecondsLeft } from "./hooks"
import { Jam } from "./Jam"
import { Name } from "./Name"
import { QrCode } from "./parts"
import { streakOf } from "./streak"
import type { TvPhase } from "./TvScreen"
import { POINTS_LAND_MS } from "./useMoments"

const SEGMENTS = 14
/** The last seconds are heard as well. */
const TICKS = 5

/** The time left: a number between two bars that run towards it. */
export function Clock({ deadline, limit, waiting }: { deadline: number | null; limit: number; waiting: boolean }) {
  const seconds = useSecondsLeft(deadline)
  useEffect(() => {
    if (seconds != null && seconds > 0 && seconds <= TICKS) sfx("tick")
  }, [seconds])

  if (seconds == null && !waiting) return null
  // Before the song starts the bars stand full and the number is still.
  const left = seconds ?? limit
  const value = Math.min(1, left / Math.max(1, limit))
  const alarm = seconds == null ? undefined : seconds <= TICKS ? "last" : seconds <= 10 ? "soon" : undefined
  const bar = { "--segments": SEGMENTS, "--value": value } as CSSProperties

  return (
    <div className="tv-clock" data-alarm={alarm} data-waiting={seconds == null || undefined}>
      <div className="hud-meter" style={bar} aria-hidden="true">
        <i />
      </div>
      <p className="hud-panel tv-clock-number" role="timer" aria-label={`${left} seconds left`}>
        <span key={alarm === "last" ? seconds : "calm"}>{left}</span>
      </p>
      <div className="hud-meter" style={bar} aria-hidden="true">
        <i />
      </div>
    </div>
  )
}

/** How everybody feels about what just happened. */
function moodOf(p: Player, round: Round, phase: TvPhase): JammerMood {
  const missed = round.guesses.some((g) => g.playerId === p.id && g.isCorrect === false)
  if (phase === "reveal") {
    if (p.id === round.result?.winnerPlayerId) return "happy"
    return missed || p.id === round.activePlayerId ? "sad" : "idle"
  }
  if (phase === "steal") return missed || p.id === round.activePlayerId ? "sad" : round.stealLockedPlayerId ? "idle" : "stealing"
  return "listening"
}

/** Everybody along the front of the stage with their points. Whoever has the turn has stepped up from here. */
export function Roster({
  players,
  round,
  history,
  phase,
  onStage,
  online,
  code,
  joinQrSvg
}: {
  players: Player[]
  round: Round
  history: readonly Round[]
  phase: TvPhase
  onStage: string | null
  online: ReadonlySet<string>
  code: string
  joinQrSvg: string
}) {
  return (
    <footer className="tv-roster">
      <ul style={{ "--n": Math.max(players.length, 4) } as CSSProperties} data-many={players.length > 6 || undefined} aria-label="Scores">
        {players.map((p) => {
          const streak = streakOf(p.id, history)
          const up = p.id === onStage
          return (
            <li key={p.id} data-up={(up && (phase !== "reveal" || p.id === round.result?.winnerPlayerId)) || undefined} data-away={!online.has(p.id) || undefined}>
              {up ? null : <Jam key={moodOf(p, round, phase)} name={p.displayName} mood={moodOf(p, round, phase)} />}
              {streak > 1 ? (
                <span className="tv-streak hud-chip hud-bass">
                  x{streak}
                  <span className="sr-only"> right in a row</span>
                </span>
              ) : null}
              <div className="hud-panel tv-plate">
                <Name>{p.displayName}</Name>
                <Score value={p.score} after={phase === "reveal" ? POINTS_LAND_MS : 0} />
              </div>
            </li>
          )
        })}
      </ul>
      <div className="tv-join hud-panel hud-white">
        <QrCode svg={joinQrSvg} />
        <p>
          Join with <b>{code}</b>
        </p>
      </div>
    </footer>
  )
}

/** `after` ms: points of a round roll in when the answer is on the screen, not while it is still dark. */
function Score({ value, after }: { value: number; after: number }) {
  return <b aria-label={String(value)}>{useCountUp(useLater(value, after), 900)}</b>
}

/** The value as it was `after` ms ago. */
function useLater<T>(value: T, after: number): T {
  const [due, setDue] = useState(value)
  useEffect(() => {
    if (!after) return setDue(value)
    const timer = window.setTimeout(() => setDue(value), after)
    return () => window.clearTimeout(timer)
  }, [value])
  return due
}

/** The same line of players in the card modes: how many cards they have of the ones they need, and their tokens. */
export function CardRoster({ session, phase, online }: { session: TvSession; phase: TvPhase; online: ReadonlySet<string> }) {
  const { room, target, tokens, timelines } = session
  const round = session.game.currentRound!
  return (
    <footer className="tv-roster tv-roster-cards">
      <ul style={{ "--n": Math.max(room.players.length, 5) } as CSSProperties} data-many={room.players.length > 7 || undefined} aria-label="Cards and tokens">
        {room.players.map((p) => (
          <CardPlate
            key={p.id}
            name={p.displayName}
            cards={timelines[p.id]?.length ?? 0}
            target={target}
            tokens={tokens[p.id] ?? 0}
            after={phase === "reveal" ? CARD_HOME_MS : 0}
            call={phase === "reveal" ? (p.id === session.table.outcome?.winnerPlayerId ? "won" : undefined) : callOf(session, round, p.id)}
            away={!online.has(p.id)}
          />
        ))}
      </ul>
    </footer>
  )
}

const CALLS = { up: "", won: "", bet: "Challenges", pass: "Lets it be", deciding: "Deciding" } as const

function CardPlate({
  name,
  cards,
  target,
  tokens,
  after,
  call,
  away
}: {
  name: string
  cards: number
  target: number
  tokens: number
  after: number
  call?: keyof typeof CALLS
  away: boolean
}) {
  return (
    <li data-call={call} data-away={away || undefined}>
      <div className="hud-panel tv-plate">
        <Name>{name}</Name>
        <p>
          <span aria-label={`${cards} of ${target} cards`}>
            <b>{useLater(cards, after)}</b>
            <i>/{target}</i>
          </span>
          <Token count={useLater(tokens, after)} size="1.8rem" />
        </p>
        {call ? <span className="sr-only">{CALLS[call]}</span> : null}
      </div>
    </li>
  )
}

/** A small code for whoever arrives late, where there is no room for it in the roster. */
export function JoinCode({ code, joinQrSvg }: { code: string; joinQrSvg: string }) {
  return (
    <div className="tv-join tv-join-corner hud-panel hud-white">
      <QrCode svg={joinQrSvg} />
      <p>
        <b>{code}</b>
      </p>
    </div>
  )
}

/** Mutes the song and the effects. The game goes on. The M key does the same. */
export function SoundSwitch({ on, toggle }: { on: boolean; toggle: () => void }) {
  return (
    <button type="button" className="tv-sound hud-chip hud-dark" aria-label="Sound" aria-pressed={on} data-muted={on ? undefined : ""} onClick={toggle}>
      <Icon name={on ? "volume" : "volume-off"} />
      <kbd>M</kbd>
    </button>
  )
}
