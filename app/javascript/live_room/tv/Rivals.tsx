import { useEffect, useState, type CSSProperties } from "react"
import type { Player } from "../domain/types"
import { SongCard, Token } from "../ui"
import { Jam } from "./Jam"
import { Name } from "./Name"
import { placeRow } from "./row"
import type { SongCard as Song, Target } from "./table"

const SHOWN_MS = 6000
const WIDTH = 31.9
const CARD = 5.6

type Props = {
  /** In the order they are shown. */
  players: Player[]
  timelines: Record<string, Song[]>
  tokens: Record<string, number>
  target: Target
}

/** Everybody's cards, one player after the other, while somebody else has the table. */
export function Rivals({ players, timelines, tokens, target }: Props) {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setTurn((n) => n + 1), SHOWN_MS)
    return () => window.clearInterval(timer)
  }, [])

  const now = players[turn % players.length]
  if (!now) return null
  const next = players.length > 1 ? players[(turn + 1) % players.length] : undefined
  const cards = timelines[now.id] ?? []
  const at = placeRow({ count: cards.length, width: WIDTH, card: CARD, gap: 0.5 })

  return (
    <aside className="tv-rivals hud-panel hud-dark" aria-label="The other players' cards">
      <div className="tv-rival" key={now.id}>
        <Jam name={now.displayName} />
        <div className="tv-rival-who">
          <Name>{now.displayName}</Name>
          <p>
            <span>
              <b>{cards.length}</b> of {target}
            </span>
            <Token count={tokens[now.id] ?? 0} size="1.9rem" />
          </p>
        </div>
        <div className="tv-cards tv-cards-small" data-tight={at.strip != null || undefined} style={{ "--strip": `${at.strip ?? CARD}rem` } as CSSProperties}>
          {cards.map((card, i) => (
            <div key={`${i} ${card.id}`} className="tv-card" style={{ "--x": `${at.cards[i]! - at.cards[0]!}rem`, zIndex: i } as CSSProperties}>
              <SongCard {...card} />
            </div>
          ))}
          {cards.length ? null : <p className="tv-no-cards">No cards yet</p>}
        </div>
      </div>
      {next ? (
        <div className="tv-rival-next" key={`next-${next.id}`}>
          <small>Then</small>
          <Jam name={next.displayName} />
          <Name>{next.displayName}</Name>
        </div>
      ) : null}
    </aside>
  )
}
