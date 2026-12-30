import { AbsoluteFill, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion"
import { Video } from "@remotion/media"
import type { CSSProperties, ReactNode } from "react"
import { body, colour, display, Label, useStep, useTall, type Shot } from "./look"

/** What the film knows about a recording. `from` is the second of the recording shown first. */
type Clip = { file: string; from?: number }

/** The TV, a point of its 1920 x 1080 in the middle of the picture. */
export function Tv({ file, from = 0, camera, children }: Clip & { camera: Shot; children?: ReactNode }) {
  const { width, height, fps } = useVideoConfig()
  return (
    <div style={{ position: "absolute", inset: 0, transformOrigin: "0 0", transform: `translate(${width / 2}px,${height / 2}px) scale(${camera.zoom}) translate(${-camera.x}px,${-camera.y}px)` }}>
      <Video src={staticFile(file)} trimBefore={Math.round(from * fps)} muted style={{ position: "absolute", width: 1920, height: 1080, boxShadow: `0 0 0 22px ${colour.ink}, 0 0 0 28px ${colour.line}` }} />
      {children}
    </div>
  )
}

const PHONE = { width: 390, height: 844 }

/** One player's phone with their name on it. `x` and `y` are its middle. */
export function Phone({ file, from = 0, name, ground, x, y, size = 1.1, style }: Clip & { name: string; ground: string; x: number; y: number; size?: number; style?: CSSProperties }) {
  const { fps } = useVideoConfig()
  const width = PHONE.width * size, height = PHONE.height * size
  return (
    <div style={{ position: "absolute", left: x - width / 2 - 12, top: y - height / 2 - 12, width, height, border: `12px solid ${colour.ink}`, borderRadius: 44, boxShadow: `0 0 0 4px ${colour.line}`, background: colour.ink, boxSizing: "content-box", ...style }}>
      <div style={{ width, height, borderRadius: 32, overflow: "hidden" }}>
        <Video src={staticFile(file)} trimBefore={Math.round(from * fps)} muted style={{ width, height }} />
      </div>
      <Label size={40} ground={ground} style={{ left: "50%", bottom: -34, transform: "translateX(-50%)" }}>{name}</Label>
    </div>
  )
}

/** Slides something in from below and out again; a number of pixels to add to its place. */
export function useVisit(from: number, to: number, distance = 1100) {
  const { fps } = useVideoConfig()
  const here = useStep(from * fps, 30), gone = useStep(to * fps, 20, Easing.bezier(0.7, 0, 0.84, 0))
  return (1 - here + gone) * distance
}

/** Big words that land with a small overshoot. */
export function Slam({ at, until, children, size = 130, ground = colour.bass, tilt = -3, style }: { at: number; until: number; children: ReactNode; size?: number; ground?: string; tilt?: number; style?: CSSProperties }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const land = useStep(at * fps, 16, Easing.bezier(0.2, 1.5, 0.4, 1))
  const gone = useStep(until * fps - 8, 8)
  if (frame < at * fps || frame >= until * fps) return null
  return <Label size={size} ground={ground} style={{ opacity: 1 - gone, transform: `translate(-50%,-50%) rotate(${tilt}deg) scale(${interpolate(land, [0, 1], [1.7, 1])})`, ...style }}>{children}</Label>
}

export type Line = { from: number; to: number; text: string; who?: "callum" | "laura"; slow?: boolean }

type Plan = { voice: { id: string; at: number; lines: unknown; cut?: number[]; slow?: number }[]; lengths: object }

/** Every line of the voice as a caption, from its first word to the next line. */
export function linesOf({ voice, lengths }: Plan): Line[] {
  const all = voice.flatMap((v) => {
    const said = v.lines as [number, string][]
    const [from, to] = v.cut ?? [0, (lengths as Record<string, number>)[v.id]!]
    return said.map(([start, text], i) => ({ from: v.at + start, to: v.at + (said[i + 1]?.[0] ?? to! - from!), text, who: v.id.endsWith("-l") ? ("laura" as const) : ("callum" as const), slow: v.slow !== undefined }))
  })
  return all.map((l, i) => ({ ...l, to: Math.min(l.to, all[i + 1]?.from ?? l.to) }))
}

/** What is said, above the bottom edge. Laura's lines are on another ground, so two voices can be told apart without sound. */
export function Captions({ lines, beside = [], bottom = 40, size = 50 }: { lines: Line[]; beside?: number[][]; bottom?: number; size?: number }) {
  const second = useCurrentFrame() / useVideoConfig().fps
  const tall = useTall()
  const line = lines.find((l) => second >= l.from && second < l.to)
  if (!line) return null
  // A line keeps its place while it is up, even when a phone comes or goes.
  const middle = (line.from + line.to) / 2
  const phone = beside.some(([from, to]) => middle >= from! && middle < to!)
  const laura = line.who === "laura"
  // Words that drag are drawn out more and more.
  const drag = line.slow ? Math.min(1, (second - line.from) / 1.8) : 0
  return (
    <div style={tall ? { position: "absolute", left: 40, right: 40, top: phone ? 700 : 1400, height: phone ? 130 : 260, display: "flex", justifyContent: "center", alignItems: "center" } : { position: "absolute", left: 40, right: phone ? 600 : 40, bottom, display: "flex", justifyContent: "center" }}>
      <div style={{ ...body, fontSize: !tall ? size : line.slow ? 62 : phone ? 52 : 80, whiteSpace: line.slow ? "nowrap" : undefined, textAlign: "center", textWrap: "balance", color: laura ? colour.ink : colour.daylight, background: laura ? colour.vocals : colour.ink, padding: "14px 28px 16px", letterSpacing: `${drag * 0.16}em` }}>{line.text}</div>
    </div>
  )
}

const SLATS = [colour.drums, colour.vocals, colour.bass, colour.melody, colour.guitar]

/** The blind falls shut over the picture, slat after slat, and the address stands on it. */
export function ShutBlind({ at, address }: { at: number; address: number }) {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const word = useStep(address * fps, 18, Easing.bezier(0.2, 1.4, 0.4, 1))
  if (frame < at * fps) return null
  const tall = height / SLATS.length
  return (
    <>
      {SLATS.map((ground, i) => {
        // The lowest one falls first, like a real blind coming down.
        const start = at * fps + (SLATS.length - 1 - i) * 3
        const fall = interpolate(frame, [start, start + 9, start + 13, start + 17], [-(tall * (i + 1) + 40), 0, -14, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
        return <div key={ground} style={{ position: "absolute", left: -20, right: -20, top: tall * i, height: tall + 2, background: ground, borderBottom: `10px solid ${colour.ink}`, boxSizing: "border-box", transform: `translateY(${fall}px)` }} />
      })}
      <div style={{ ...display, position: "absolute", left: "50%", top: "50%", whiteSpace: "nowrap", fontSize: width > height ? 150 : 96, color: colour.daylight, background: colour.ink, padding: "0.3em 0.5em 0.34em", opacity: word > 0 ? 1 : 0, transform: `translate(-50%,-50%) rotate(-3deg) scale(${interpolate(word, [0, 1], [1.6, 1])})` }}>blindjam.com</div>
    </>
  )
}

/** The scenes hang side by side on one long wall, and the picture glides from each to the next. Two neighbours overlap for that many seconds. */
export function Glide({ first, last, frames, seconds, children }: { seconds: number; first: boolean; last: boolean; frames: number; children: ReactNode }) {
  const { fps, width } = useVideoConfig()
  const long = seconds * fps
  const come = useStep(0, long, AWAY), go = useStep(frames - long, long, AWAY)
  const x = (first ? 0 : 1 - come) - (last ? 0 : go)
  return <AbsoluteFill style={{ background: colour.raised, overflow: "hidden", transform: `translateX(${x * (width + 60)}px)` }}>{children}</AbsoluteFill>
}
const AWAY = Easing.bezier(0.7, 0, 0.2, 1)
