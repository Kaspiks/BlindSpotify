import { useEffect, useRef, useState, type CSSProperties } from "react"

export type Tone = "ink" | "daylight" | "drums" | "bass" | "guitar" | "melody" | "vocals"

/** Ends after the last slat: 420 ms plus four delays of 45 ms. */
const DURATION = 640

/** Full-screen slats that open over the new screen each time `on` changes. Taps go straight through. */
export function SlatWipe({ on, tone }: { on: string | number; tone: Tone }) {
  const last = useRef(on)
  const [run, setRun] = useState(0)

  // While rendering, not in an effect, so the new screen is never seen before the slats cover it.
  if (last.current !== on) {
    last.current = on
    setRun((n) => n + 1)
  }

  useEffect(() => {
    if (!run) return
    const timer = window.setTimeout(() => setRun(0), DURATION)
    return () => window.clearTimeout(timer)
  }, [run])

  if (!run) return null
  return (
    <div key={run} className="slat-wipe" aria-hidden="true" style={{ "--wipe-tone": `var(--color-${tone})` } as CSSProperties}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} style={{ "--i": i } as CSSProperties} />
      ))}
    </div>
  )
}
