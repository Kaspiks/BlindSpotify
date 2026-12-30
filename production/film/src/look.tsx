import { useCurrentFrame, useVideoConfig, interpolate, Easing, continueRender, delayRender, staticFile } from "remotion"
import type { CSSProperties, ReactNode } from "react"

/** From app/assets/tailwind/tokens.css; what each means is in DESIGN.md. */
export const colour = { ink: "#0e2226", raised: "#183238", line: "#37545a", daylight: "#edf2ee", drums: "#ff6242", bass: "#ffc52e", guitar: "#35c98a", melody: "#6fc3ff", vocals: "#ff9bcb" }
export const display: CSSProperties = { fontFamily: "Anybody", fontWeight: 900, fontStretch: "125%", lineHeight: 1 }
export const body: CSSProperties = { fontFamily: "Familjen Grotesk", fontWeight: 600, lineHeight: 1.15 }

const loading = delayRender("fonts")
Promise.all([
  new FontFace("Anybody", `url(${staticFile("anybody-latin.woff2")})`, { weight: "100 900", stretch: "50% 150%", ascentOverride: "85%", descentOverride: "18%" }).load(),
  new FontFace("Familjen Grotesk", `url(${staticFile("familjen-grotesk-latin.woff2")})`, { weight: "400 700" }).load()
]).then((fonts) => { fonts.forEach((f) => document.fonts.add(f)); continueRender(loading) })

const out = Easing.bezier(0.16, 1, 0.3, 1)
const both = Easing.bezier(0.65, 0, 0.35, 1)

/** From 0 to 1, beginning at a frame and lasting that many frames. */
export function useStep(at: number, frames: number, easing = out) {
  return interpolate(useCurrentFrame(), [at, at + frames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing })
}

/** Is the picture taller than wide, as for phones? */
export const useTall = () => { const { width, height } = useVideoConfig(); return height > width }

/** A shot for the tall picture: the point of the TV that stands in the middle of the width, at that height of the screen. */
export const shot = (at: number, x: number, y: number, zoom: number, screenY: number, frames?: number): Shot => ({ at, x, y: y + (960 - screenY) / zoom, zoom, frames })

export type Shot = { at: number; x: number; y: number; zoom: number; frames?: number }

/** The camera: the point of the picture that is in the middle, and how close. It travels to each shot and then holds still. */
export function useCamera(shots: Shot[]): Shot {
  const frame = useCurrentFrame()
  return shots.slice(1).reduce((now, next) => {
    const t = interpolate(frame, [next.at, next.at + (next.frames ?? 42)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: both })
    const mix = (a: number, b: number) => a + (b - a) * t
    return { at: next.at, x: mix(now.x, next.x), y: mix(now.y, next.y), zoom: mix(now.zoom, next.zoom) }
  }, shots[0])
}

export function Label({ children, ground = colour.daylight, ink = colour.ink, size = 64, style }: { children: ReactNode; ground?: string; ink?: string; size?: number; style?: CSSProperties }) {
  return (
    <div style={{ ...display, position: "absolute", whiteSpace: "nowrap", fontSize: size, color: ink, background: ground, padding: `${size * 0.26}px ${size * 0.42}px`, border: `${size * 0.07}px solid ${colour.ink}`, boxShadow: `${size * 0.1}px ${size * 0.1}px 0 ${colour.ink}`, ...style }}>
      {children}
    </div>
  )
}
