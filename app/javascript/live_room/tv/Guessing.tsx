import { useRef } from "react"
import type { Player, Round } from "../domain/types"
import { Icon } from "../ui"
import { Jam } from "./Jam"
import { Fit, PRIMARY, nameOf } from "./parts"
import { PlayedCards } from "./PlayedCards"
import type { CardPlay } from "./protocol"
import { useBounce, type Levels } from "./useLevels"

export type SongTrouble = { soundBlocked: boolean; songError: string | null; onRetry: () => void }

type Props = SongTrouble & {
  round: Round
  players: Player[]
  plays: CardPlay[]
  /** Somebody got it wrong a moment ago. */
  wrong: boolean
  playlistName: string
  levels: Levels
  playing: boolean
}

const wrongGuesses = (round: Round) => round.guesses.filter((g) => g.isCorrect === false)

/** Who stands large on the stage: whoever is stealing, whoever just got it wrong, or whoever's turn it is. */
export function onStage(round: Round): string {
  if (round.phase === "steal_locked") return round.stealLockedPlayerId ?? round.activePlayerId
  if (round.phase === "steal_open") return wrongGuesses(round).at(-1)?.playerId ?? round.activePlayerId
  return round.activePlayerId
}

export function Guessing({ round, players, plays, wrong, soundBlocked, songError, playlistName, levels, playing, onRetry }: Props) {
  const finding = round.phase === "loading_track"
  const stealing = round.phase === "steal_locked"
  const open = round.phase === "steal_open"
  const hero = nameOf(players, onStage(round))
  const missed = open ? wrongGuesses(round).at(-1) : undefined
  const figure = useRef<HTMLDivElement>(null)
  useBounce(figure, levels, playing && !open)

  const [title, hint] = stealing
    ? [`${hero} is stealing`, "One guess: title or artist."]
    : open && !wrong
      ? ["Steal it!", "First to tap Steal on their phone gets one guess."]
      : open
        ? ["Not this one", `${hero} got it wrong.`]
        : [
            `${hero}, name it!`,
            songError ? "No song yet." : finding ? "Finding a song…" : "Title or artist. Add the year for extra points."
          ]

  return (
    <main className="tv-guessing">
      <p className="tv-where">
        <span className="hud-chip hud-white">Round {round.number}</span>
        <span className="hud-chip hud-dark">
          <Icon name="playlist" />
          <span>{playlistName}</span>
        </span>
      </p>

      <div className="tv-hero" key={`${hero}-${round.phase === "steal_locked"}`} data-sneaks={stealing || undefined}>
        <div ref={figure} className="tv-hero-figure">
          <Jam cast active name={hero} mood={stealing ? "stealing" : open ? "sad" : finding ? "idle" : "listening"} />
        </div>
      </div>

      {missed ? (
        <div className="tv-bubble" key={missed.id}>
          <div className="hud-panel hud-white">
            <Fit max={2.4} min={1.4}>
              {missed.text ? `“${missed.text}”` : "No idea"}
            </Fit>
          </div>
          <span className="tv-nope hud-title hud-drums">Nope</span>
        </div>
      ) : null}

      <PlayedCards key={round.id} plays={plays} players={players} />

      <div className={`tv-call hud-panel ${stealing || (open && !wrong) ? "hud-drums" : "hud-dark"}`} aria-live="polite">
        <Fit as="h1" key={title} className="tv-pop" max={stealing || open ? 3.1 : 3.75} min={1.7}>
          {title}
        </Fit>
        <p>{hint}</p>
      </div>

      <SongAlert soundBlocked={soundBlocked} songError={songError} onRetry={onRetry} />
    </main>
  )
}

/** What keeps the song from being heard, and the button that solves it. */
export function SongAlert({ soundBlocked, songError, onRetry }: SongTrouble) {
  if (songError) {
    return (
      <div className="tv-alert hud-panel hud-bass" role="alert" data-line>
        <p>{songError}</p>
        <button type="button" className={PRIMARY} autoFocus onClick={onRetry}>
          Try again
        </button>
      </div>
    )
  }
  if (!soundBlocked) return null
  return (
    <div className="tv-alert hud-panel hud-bass" role="alert" data-line>
      <p>The browser is holding the sound back.</p>
      {/* Any click or key turns the sound on (TvAudio); the button gives a remote something to press. */}
      <button type="button" className={PRIMARY} autoFocus>
        Turn the sound on
      </button>
    </div>
  )
}
