import { AbsoluteFill, Audio, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion"
import { Video } from "@remotion/media"
import { body, colour, Label, useCamera, useStep, type Shot } from "./look"

/** Where the slats stand in the recording, as corners in 1920 x 1080. Traced from the pictures. */
type Corners = [number, number][]
type Line = { from: number; to: number; text: string }
export type PlayACardProps = { grab: number; out: number; seconds: number; drums: Corners; blind: Corners; sound?: string; captions?: Line[]; fade?: boolean }

const points = (c: Corners) => c.map((p) => p.join(",")).join(" ")
const PHONE = { width: 390, height: 844, shown: 1.1 }

export function PlayACard({ grab, out, seconds, drums, blind, sound, captions, fade = true }: PlayACardProps) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const f = (s: number) => Math.round(s * fps)
  const shots: Shot[] = [
    { at: 0, x: 960, y: 540, zoom: 1 },
    { at: f(0.6), x: 1130, y: 480, zoom: 1.22 },
    { at: f(grab - 1.1), x: 1307, y: 560, zoom: 0.7 },
    { at: f(out + 0.35), x: 1130, y: 480, zoom: 1.22, frames: 48 },
    { at: f(seconds - 2), x: 960, y: 540, zoom: 1, frames: 54 }
  ]
  const camera = useCamera(shots)
  // Alone in the light first. When the card lands the light goes to the four that are left.
  const alone = useStep(f(0.9), 24) * (1 - useStep(f(grab - 1.1), 20))
  const four = useStep(f(out + 0.35), 18) * (1 - useStep(f(seconds - 2), 24))
  const phoneIn = useStep(f(grab - 1.2), 30)
  const phoneOut = useStep(f(out + 0.5), 22, Easing.bezier(0.7, 0, 0.84, 0))
  const label = useStep(f(out + 0.55), 14)
  const labelGone = useStep(f(seconds - 2.1), 10)
  const middle = drums.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0])
  // Without a voice yet these stand where the words will be.
  const lines = captions ?? [
    { from: 0.9, to: 2.6, text: "Hear those drums?" }, { from: 2.8, to: out, text: "Play a trick on Leo." },
    { from: out + 0.3, to: out + 1.6, text: "(drums stop)" }, { from: out + 1.8, to: seconds - 1, text: "Fifteen seconds without them. Rude. I love it." }
  ]
  const tilt = (Math.atan2(drums[1][1] - drums[0][1], drums[1][0] - drums[0][0]) * 180) / Math.PI

  return (
    <AbsoluteFill style={{ background: colour.raised, overflow: "hidden" }}>
      <AbsoluteFill style={{ transformOrigin: "0 0", transform: `translate(960px,540px) scale(${camera.zoom}) translate(${-camera.x}px,${-camera.y}px)` }}>
        <Video src={staticFile("play-a-card-tv.mp4")} muted style={{ position: "absolute", width: 1920, height: 1080, boxShadow: `0 0 0 22px ${colour.ink}, 0 0 0 28px ${colour.line}` }} />
        <svg width={1920} height={1080} style={{ position: "absolute" }}>
          <defs>
            <filter id="soft"><feGaussianBlur stdDeviation={7} /></filter>
            <mask id="drums"><rect width={1920} height={1080} fill="white" /><polygon points={points(drums)} fill="black" stroke="black" strokeWidth={14} strokeLinejoin="round" filter="url(#soft)" /></mask>
            <mask id="blind"><rect width={1920} height={1080} fill="white" /><polygon points={points(blind)} fill="black" stroke="black" strokeWidth={14} strokeLinejoin="round" filter="url(#soft)" /></mask>
          </defs>
          <rect width={1920} height={1080} fill={colour.ink} opacity={alone * 0.68} mask="url(#drums)" />
          <rect width={1920} height={1080} fill={colour.ink} opacity={four * 0.6} mask="url(#blind)" />
        </svg>
        <Label size={46} ground={colour.drums} style={{ left: middle[0] - 25, top: middle[1] + 8, opacity: label > 0 ? 1 - labelGone : 0, transform: `translate(-50%,-50%) rotate(${tilt}deg) scale(${interpolate(label, [0, 1], [1.4, 1])})` }}>
          Gone
        </Label>
      </AbsoluteFill>
      <Phone x={interpolate(phoneIn, [0, 1], [620, 0]) + phoneOut * 620} name="Maya" />
      {lines.map((l) => <Caption key={l.from} from={l.from} to={l.to}>{l.text}</Caption>)}
      {sound && <Audio src={staticFile(sound)} />}
      {fade && <AbsoluteFill style={{ background: colour.ink, opacity: interpolate(frame, [f(seconds) - 10, f(seconds) - 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />}
    </AbsoluteFill>
  )
}

function Phone({ x, name }: { x: number; name: string }) {
  if (x >= 619) return null
  const width = PHONE.width * PHONE.shown, height = PHONE.height * PHONE.shown
  return (
    <div style={{ position: "absolute", right: 60, top: 64, width, height, transform: `translateX(${x}px)`, border: `12px solid ${colour.ink}`, borderRadius: 44, overflow: "hidden", boxShadow: `0 0 0 4px ${colour.line}`, background: colour.ink, boxSizing: "content-box" }}>
      <Video src={staticFile("play-a-card-maya.mp4")} muted style={{ width, height }} />
      <Label size={40} style={{ left: "50%", bottom: 40, transform: "translateX(-50%)" }} ground={colour.melody}>{name}</Label>
    </div>
  )
}

function Caption({ from, to, children }: { from: number; to: number; children: string }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  if (frame < from * fps || frame >= to * fps) return null
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 40, display: "flex", justifyContent: "center" }}>
      <div style={{ ...body, fontSize: 50, color: colour.daylight, background: colour.ink, padding: "14px 28px 16px" }}>{children}</div>
    </div>
  )
}
