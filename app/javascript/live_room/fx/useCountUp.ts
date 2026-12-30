import { useEffect, useRef, useState } from "react"

/** The number to show while it counts from its last value to `value`. */
export function useCountUp(value: number, ms = 600): number {
  const [shown, setShown] = useState(value)
  const shownRef = useRef(value)

  useEffect(() => {
    const from = shownRef.current
    const set = (n: number) => {
      shownRef.current = n
      setShown(n)
    }
    if (from === value) return
    if (document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      set(value)
      return
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / ms))
      const next = t === 1 ? value : Math.round(from + (value - from) * (1 - (1 - t) ** 4))
      if (next !== shownRef.current) set(next)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    // Frames stop in a hidden page, so land on the real number there.
    const finish = () => document.hidden && set(value)
    document.addEventListener("visibilitychange", finish)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("visibilitychange", finish)
    }
  }, [value, ms])

  return shown
}
