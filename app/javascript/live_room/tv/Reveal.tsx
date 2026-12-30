import type { Player, Round } from "../domain/types"
import { Cover } from "../ui"
import { Jam } from "./Jam"
import { Fit, PRIMARY, QUIET, nameOf } from "./parts"
import { streakOf } from "./streak"

/**
 * The answer: half a beat of dark, the blind blasts open, the cover flies through, then title, year and points slam in.
 * All of it is there from the start and only moves in (stage.css), so the buttons work at once.
 */
export function Reveal({
  round,
  players,
  history,
  yearBonus,
  onNext,
  onFinish
}: {
  round: Round
  players: Player[]
  history: readonly Round[]
  yearBonus: number
  onNext: () => void
  onFinish: () => void
}) {
  const { card, result } = round
  const winner = players.find((p) => p.id === result?.winnerPlayerId)
  const points = winner && result ? (result.pointsAwarded[winner.id] ?? 0) : 0
  const stolen = result?.kind === "steal_correct"
  const streak = winner && !stolen ? streakOf(winner.id, history) : 0
  const figure = winner?.displayName ?? nameOf(players, round.activePlayerId)

  return (
    <main className="tv-reveal">
      <div className="tv-cover">
        <Cover url={card?.artworkUrl} seed={card?.cardId ?? round.id} />
      </div>

      <div className="tv-answer">
        {card?.year ? <p className="tv-year hud-title hud-bass">{card.year}</p> : null}
        <div className="tv-title hud-panel hud-dark">
          <Fit as="h1" max={5.5} min={2.1}>
            {card?.title ?? ""}
          </Fit>
        </div>
        <p className="tv-artist hud-panel hud-white">
          <span>{card?.artist}</span>
        </p>
      </div>

      <div className="tv-verdict" data-kind={winner ? (stolen ? "stolen" : "won") : "nobody"}>
        <div className="tv-verdict-figure">
          <Jam name={figure} mood={winner ? "happy" : "sad"} />
        </div>
        <div className={`hud-panel ${winner ? (stolen ? "hud-drums" : "hud-guitar") : "hud-dark"}`}>
          {winner ? <b className="tv-points">+{points}</b> : null}
          <div className="tv-verdict-words">
            <Fit max={2.6} min={1.25}>
              {!winner
                ? "Nobody got this one"
                : stolen
                  ? `${winner.displayName} stole it from ${nameOf(players, round.activePlayerId)}`
                  : `${winner.displayName} got it`}
            </Fit>
            {result?.matchDetail?.yearMatched ? <p>{yearBonus} of them for the year</p> : null}
          </div>
          {streak > 1 ? <span className="tv-streak hud-chip hud-bass">x{streak} streak</span> : null}
        </div>
      </div>

      <div className="tv-actions" data-line>
        <button type="button" className={PRIMARY} autoFocus onClick={onNext}>
          Next round
        </button>
        <button type="button" className={QUIET} onClick={onFinish}>
          End game
        </button>
      </div>
    </main>
  )
}
