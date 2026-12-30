import { useCallback, useEffect, useRef, type RefObject } from "react"
import { SLATS } from "../ui"
import { STEMS } from "./cards"

/** Slats fly up with the sound and settle slowly. Shares of the way per 1/60 s. */
const RISE = 0.55
const SETTLE = 0.14

export type Levels = () => ArrayLike<number>

/**
 * How loud each part of the song is right now, 0 to 1, in the order of the slats. Everything that moves with the music reads
 * this, as often as it likes: the values change once per frame.
 */
export function useLevels(readLevels: (out: Float32Array) => void, playing: boolean): Levels {
  const on = useRef(playing)
  on.current = playing
  const state = useRef({ at: 0, heard: new Float32Array(STEMS.length), shown: new Float32Array(SLATS.length) })

  return useCallback(() => {
    const s = state.current
    const now = performance.now()
    const frames = Math.min(6, (now - s.at) / (1000 / 60))
    if (frames < 0.5) return s.shown
    s.at = now
    s.heard.fill(0)
    if (on.current) readLevels(s.heard)
    SLATS.forEach((name, i) => {
      const target = Math.min(1, s.heard[STEMS.indexOf(name)]! * 0.78)
      const step = target > s.shown[i]! ? RISE : SETTLE
      s.shown[i]! += (target - s.shown[i]!) * (1 - (1 - step) ** frames)
    })
    return s.shown
  }, [readLevels])
}

/** Calls `draw` on every frame while `running`, but not in a hidden page or for people who asked for less motion. */
export function useFrames(running: boolean, draw: () => void): void {
  const latest = useRef(draw)
  latest.current = draw

  useEffect(() => {
    if (!running || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const step = () => {
      latest.current()
      frame = requestAnimationFrame(step)
    }
    const follow = () => {
      cancelAnimationFrame(frame)
      if (!document.hidden) frame = requestAnimationFrame(step)
    }
    follow()
    document.addEventListener("visibilitychange", follow)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("visibilitychange", follow)
    }
  }, [running])
}

/** Makes something bounce with the drums and the bass of the song. */
export function useBounce(el: RefObject<HTMLElement | null>, levels: Levels, running: boolean): void {
  useFrames(running, () => {
    const now = levels()
    const beat = Math.max(now[0]!, now[2]! * 0.8)
    if (el.current) el.current.style.transform = `scale(${(1 + beat * 0.025).toFixed(3)}, ${(1 - beat * 0.055).toFixed(3)})`
  })
}
