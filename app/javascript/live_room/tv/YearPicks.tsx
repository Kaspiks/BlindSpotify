import type { CSSProperties } from "react"
import type { Player } from "../domain/types"
import { Token } from "../ui"
import { Name } from "./Name"
import { nameOf } from "./parts"
import type { Bet, Outcome } from "./table"

const WIDTH = 61
const LARGEST = 15
const GAP = 0.9
const eachWidth = (count: number) => Math.min(LARGEST, (WIDTH + GAP) / Math.max(1, count) - GAP)

/** How wide `count` years beside each other are, in rem. */
export const picksWidth = (count: number) => (count ? count * (eachWidth(count) + GAP) - GAP : 28)

const off = (years: number) => (years === 0 ? "Exact" : years === 1 ? "1 year off" : `${years} years off`)

/** Everybody's year beside each other, earliest first. When the answer is out each says how far off it was. */
export function YearPicks({ picks, ownerId, players, outcome }: { picks: Bet[]; ownerId: string; players: Player[]; outcome: Outcome | null }) {
  const sorted = picks.filter((p) => p.year != null).sort((a, b) => a.year! - b.year!)
  const each = eachWidth(sorted.length)
  if (!sorted.length) return <p className="tv-no-picks hud-panel hud-dark">Nobody has said a year</p>
  return (
    <ul className="tv-picks" style={{ "--each": `${each}rem` } as CSSProperties} aria-label="Years">
      {sorted.map((p) => (
        <li key={p.playerId} data-coin={p.playerId === ownerId ? undefined : p.playerId} data-owner={p.playerId === ownerId || undefined} data-best={(outcome && outcome.winnerPlayerId === p.playerId) || undefined}>
          <div className={`hud-panel ${outcome?.winnerPlayerId === p.playerId ? "hud-guitar" : p.playerId === ownerId ? "hud-bass" : "hud-white"}`}>
            <b>{p.year}</b>
            {outcome ? <small>{off(Math.abs(p.year! - outcome.year))}</small> : null}
          </div>
          <Token owner={nameOf(players, p.playerId)} size={each < 7 ? "3.2rem" : "4.5rem"} />
          <Name>{nameOf(players, p.playerId)}</Name>
        </li>
      ))}
    </ul>
  )
}
