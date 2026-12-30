import type { CSSProperties } from "react"
import { CardFront } from "../controller/CardArt"
import type { Player } from "../domain/types"
import { useArrivals } from "../fx"
import { CARDS, describePlay } from "./cards"
import { nameOf } from "./parts"
import type { CardPlay } from "./protocol"

/** Cards of this round. A new one is thrown at the blind, then joins the pile beside it. */
export function PlayedCards({ plays, players }: { plays: CardPlay[]; players: Player[] }) {
  const thrown = useArrivals(plays.map((p) => p.playerId))
  if (!plays.length) return null
  const last = plays.at(-1)!
  // More than fit beside each other: only the latest ones stay on the table.
  const shown = plays.slice(-3)

  return (
    <aside className="tv-played" aria-live="polite">
      <ul>
        {shown.map((play, i) => (
          <li
            key={play.playerId}
            className={thrown.has(play.playerId) ? "tv-throw" : ""}
            style={{ "--i": i, "--from-end": shown.length - 1 - i } as CSSProperties}
            aria-hidden="true"
          >
            <CardFront card={play.card} stem={play.stem} name={CARDS[play.card].name} />
          </li>
        ))}
      </ul>
      <p key={last.playerId} className="hud-chip hud-white">
        <span>
          <b>{nameOf(players, last.playerId)}</b> played {describePlay(last.card, last.stem, last.part, last.amount)}
        </span>
      </p>
    </aside>
  )
}
