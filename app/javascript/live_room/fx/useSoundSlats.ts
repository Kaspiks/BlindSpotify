import { useEffect, useRef, type RefObject } from "react"

const REST = 0.06

/**
 * Moves the direct children of `ref` with the sound. `readLevels` returns 0-1 for each child.
 * Writes styles directly, so React does not render on every frame.
 */
export function useSoundSlats(
  ref: RefObject<HTMLElement | null>,
  readLevels: () => readonly number[],
  { playing }: { playing: boolean }
) {
  const read = useRef(readLevels)
  read.current = readLevels

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const slats = () => Array.from(el.children) as HTMLElement[]
    const rest = (level: number) => slats().forEach((s) => (s.style.transform = `scaleY(${level})`))
    if (!playing) {
      rest(REST)
      return
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      rest(0.5)
      return
    }

    const shown: number[] = []
    let frame = requestAnimationFrame(function step() {
      const levels = read.current()
      slats().forEach((slat, i) => {
        const target = Math.min(1, Math.max(REST, levels[i] ?? 0))
        const now = shown[i] ?? REST
        // Quick up, slow down, like a needle on a meter.
        const next = now + (target - now) * (target > now ? 0.5 : 0.14)
        shown[i] = next
        slat.style.transform = `scaleY(${next.toFixed(3)})`
      })
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [ref, playing])
}
