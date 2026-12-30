import { m } from "motion/react"
import type { CSSProperties, ReactNode } from "react"
import { Buddy } from "../../../controller/Buddy"
import { SLATS } from "../../../ui/coverSlats"

export type Standing = { id: string; name: string; score: number; /** Decides the order when the score alone does not. */ rank?: number; away?: boolean; note?: ReactNode; action?: ReactNode }

/** Place of a score, with ties sharing one. */
export const placeOf = (score: number, all: { score: number }[]) => all.filter((p) => p.score > score).length + 1

/**
 * Everyone as a slat. In the final result (`final`) its length is the score and it takes a slat colour; while a song
 * plays colours mean parts of the song, so there it stays plain.
 */
export function Standings({ players, selfId, activeId, final, unit = "points" }: { players: Standing[]; selfId?: string | null; activeId?: string | null; final?: boolean; unit?: "points" | "cards" }) {
  const rank = (p: Standing) => p.rank ?? p.score
  const all = players.map((p) => ({ score: rank(p) }))
  const sorted = [...players].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name))
  const best = Math.max(1, sorted[0]?.score ?? 0)
  return (
    <ol className={`standings ${final ? "standings-final" : ""}`}>
      {sorted.map((p, i) => (
        <m.li
          key={p.id}
          layout={final ? false : "position"}
          className={final ? "fx-enter" : undefined}
          style={final ? ({ "--i": i } as CSSProperties) : undefined}
          data-stem={final ? SLATS[i % SLATS.length] : undefined}
          data-self={p.id === selfId || undefined}
          data-active={p.id === activeId || undefined}
        >
          {final && p.score > 0 ? <span className="standings-bar" aria-hidden="true" style={{ transform: `scaleX(${p.score / best})` }} /> : null}
          <span className="standings-place">{placeOf(rank(p), all)}</span>
          <Buddy player={p} mood={final && placeOf(rank(p), all) === 1 && p.score > 0 ? "winner" : "idle"} className="row-buddy is-still" />
          <span className="standings-name">
            <span className={p.away ? "standings-away" : undefined}>{p.name}</span>
            {p.id === selfId ? <span className="standings-note">you</span> : null}
            {p.away ? <span className="standings-note">away</span> : null}
            {p.note ? <span className="standings-note">{p.note}</span> : null}
          </span>
          <span className="standings-score">
            <span key={p.score} className="fx-flip inline-block">
              {p.score}
            </span>
            <span className="sr-only"> {unit}</span>
          </span>
          {p.action}
        </m.li>
      ))}
    </ol>
  )
}

export function ordinal(n: number): string {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th")
  return `${n}${suffix}`
}
