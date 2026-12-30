import { useRef } from "react"
import { SLATS } from "../../../ui/coverSlats"

/** Time left as five slats that go out one after another, in the order of the logo. The number next to it is the exact time. */
export function TimeSlats({ seconds, phaseKey, total }: { seconds: number | null; phaseKey: string; total: number }) {
  const seen = useRef({ key: "", total: 0 })
  if (seen.current.key !== phaseKey) seen.current = { key: phaseKey, total }
  if (seconds != null && seconds > seen.current.total) seen.current.total = seconds
  /** How many segments are still full, with the one that is running out as a fraction. */
  const energy = seconds == null ? 0 : (seconds / seen.current.total) * SLATS.length
  return (
    <div className="time-slats" aria-hidden="true" data-idle={seconds == null || undefined}>
      {SLATS.map((s, i) => (
        <span key={s} data-stem={s} data-lit={i < energy || undefined}>
          <i style={{ transform: `scaleX(${Math.min(1, Math.max(0, energy - i))})` }} />
        </span>
      ))}
    </div>
  )
}

/** Seconds as 0:07. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
