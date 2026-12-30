import type { CSSProperties } from "react"

/** Shown to the left and right of the year in the window. */
const SIDE = 3
/** Where the dial rests before anybody has touched it. */
const REST = 1985

/** The year the player is holding, rolling past like the dial of an old radio. */
export function YearDial({ year }: { year: number | null }) {
  const at = year ?? REST
  return (
    <div className="tv-dial" data-idle={year == null || undefined} style={{ "--at": at } as CSSProperties}>
      <div className="tv-dial-ticks" aria-hidden="true" />
      <ul aria-hidden="true">
        {Array.from({ length: SIDE * 2 + 1 }, (_, i) => at - SIDE + i).map((y) => (
          <li key={y} data-here={y === at || undefined} style={{ "--off": y - at } as CSSProperties}>
            {y === at && year == null ? "?" : y}
          </li>
        ))}
      </ul>
      <p className="sr-only">{year == null ? "No year yet" : year}</p>
    </div>
  )
}
