import { useEffect } from "react"
import type { TvIntent } from "./protocol"
import { MODES, MODE_INFO, TARGETS, type GameMode, type Target } from "./table"

type Props = {
  mode: GameMode
  target: Target
  /** Songs of the playlist that have a year. */
  dated: number
  players: number
  act: (intent: TvIntent) => void
}

/** How to play and how long. The captain's phone changes the same settings, so this also shows what they chose. */
export function ModePicker({ mode, target, dated, players, act }: Props) {
  const off = dated === 0
  // Somebody chose a card mode on their phone, or with another playlist: it could never find a song.
  useEffect(() => {
    if (off && mode !== "classic") act({ kind: "set_mode", mode: "classic" })
  }, [off, mode])

  const cards = mode !== "classic"
  const short = cards && dated < players * target
  return (
    <div className="tv-modes">
      <div className="tv-modes-line" data-line role="group" aria-label="Game">
        {MODES.map((m) => (
          <button key={m} type="button" className="tv-pick" aria-pressed={m === mode} disabled={off && m !== "classic"} onClick={() => act({ kind: "set_mode", mode: m })}>
            <span>{MODE_INFO[m].name}</span>
          </button>
        ))}
      </div>
      <div className="tv-modes-about">
        <p className="tv-modes-text hud-panel hud-dark" aria-live="polite">
          <span>{MODE_INFO[mode].text}</span>
          {off ? <b>The other games need songs with a year, and this playlist has none.</b> : null}
          {short ? <b>Only {dated === 1 ? "1 song has" : `${dated} songs have`} a year. They may run out or repeat.</b> : null}
        </p>
        {cards ? (
          <div className="tv-modes-line tv-modes-target" data-line role="group" aria-label="Cards to win">
            <span>Cards to win</span>
            {TARGETS.map((t) => (
              <button key={t} type="button" className="tv-pick" aria-pressed={t === target} onClick={() => act({ kind: "set_mode", target: t })}>
                <span>{t}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
