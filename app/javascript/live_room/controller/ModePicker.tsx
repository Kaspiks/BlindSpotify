import { buzz } from "../fx"
import { MODES, MODE_INFO, TARGETS, type GameMode, type Target } from "../tv/table"
import type { TvIntent } from "../tv/protocol"

/** What the captain reads under the switch. The whole text is on the TV and on everybody else's phone. */
const SHORT: Record<GameMode, string> = {
  classic: "Name the song. Miss it and others can steal.",
  timeline: "Put each song in its place in time.",
  year: "The closest year gets the card."
}

/** What to play, and to how many cards. The captain chooses; `send` is missing for everybody else, who see the choice. */
export function ModePicker({ mode, target, send }: { mode: GameMode; target: Target; send?: (i: TvIntent) => void }) {
  if (!send) {
    return (
      <section className="mode-told" aria-live="polite">
        <h2 className="title-sm">
          {MODE_INFO[mode].name}
          {mode === "classic" ? "" : `, first to ${target} cards`}
        </h2>
        <p className="body">{MODE_INFO[mode].text}</p>
      </section>
    )
  }
  const choose = (change: { mode?: GameMode; target?: Target }) => {
    buzz("tap")
    send({ kind: "set_mode", ...change })
  }
  return (
    <section className="modes">
      <fieldset className="mode-list">
        <legend className="sr-only">Game</legend>
        {MODES.map((id) => (
          <label key={id} className="mode-choice">
            <input type="radio" name="mode" className="sr-only" checked={mode === id} onChange={() => choose({ mode: id })} />
            <b>{MODE_INFO[id].name}</b>
          </label>
        ))}
      </fieldset>
      <p className="mode-text" aria-live="polite">
        {SHORT[mode]}
      </p>
      {mode === "classic" ? null : (
        <fieldset className="mode-target">
          <legend className="sr-only">Cards to win</legend>
          <span aria-hidden="true">Cards to win</span>
          {TARGETS.map((n) => (
            <label key={n}>
              <input type="radio" name="target" className="sr-only" checked={target === n} onChange={() => choose({ target: n })} />
              <b>{n}</b>
            </label>
          ))}
        </fieldset>
      )}
    </section>
  )
}
