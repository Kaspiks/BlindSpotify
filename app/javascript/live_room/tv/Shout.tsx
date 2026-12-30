import type { Player, Round } from "../domain/types"
import { Fit, nameOf } from "./parts"
import { useAtLeast } from "./useMoments"

/** "Anna's up", or "Chris is up" where an extra s would stumble. */
const upNow = (name: string) => (/s$/i.test(name) ? `${name} is up!` : `${name}'s up!`)

/**
 * Whose turn it is, across the whole stage while the song is being found. Then it gets out of the way.
 * Everything it says also stands in the panels, so it is hidden from screen readers.
 */
export function TurnShout({ round, players, finding }: { round: Round; players: Player[]; finding: boolean }) {
  const first = round.number === 1
  const here = useAtLeast(finding, first ? 2300 : 1300)
  return (
    <div className="tv-shout" data-gone={!here || undefined} data-first={first || undefined} aria-hidden="true">
      <div className="tv-shout-band" />
      <p className="tv-shout-kicker">{first ? "Round 1" : `Round ${round.number}`}</p>
      {first ? <p className="tv-shout-ready hud-title hud-bass">Get ready</p> : null}
      <Fit max={13} min={5} className="tv-shout-name" textClass="hud-title">
        {upNow(nameOf(players, round.activePlayerId))}
      </Fit>
    </div>
  )
}

export function StealShout({ text = "Steal it!" }: { text?: string }) {
  return (
    <div className="tv-slam" aria-hidden="true">
      <span className="tv-speedlines" />
      <p className="hud-title">{text}</p>
    </div>
  )
}
