import { AbsoluteFill, Audio, Easing, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion"
import { Video } from "@remotion/media"
import type { ReactNode } from "react"
import { colour, Label, shot, useCamera, useStep, useTall } from "./look"
import { PlayACard } from "./PlayACard"
import { SlowDown } from "./SlowDown"
import { Captions, Phone, ShutBlind, Slam, Tv, useVisit, type Line } from "./parts"
import plan from "./plan.json"

export const SECONDS = plan.seconds
const { scenes } = plan
const lengths = plan.lengths as Record<string, number>

/** Every line of the voice as a caption, from its first word to the next line. */
const lines: Line[] = plan.voice.flatMap((v) => {
  const said = v.lines as [number, string][]
  const [from, to] = "cut" in v ? v.cut! : [0, lengths[v.id]!]
  return said.map(([start, text], i) => ({ from: v.at + start, to: v.at + (said[i + 1]?.[0] ?? to! - from!), text, who: v.id.endsWith("-l") ? ("laura" as const) : ("callum" as const), slow: "slow" in v }))
}).map((l, i, all) => ({ ...l, to: Math.min(l.to, all[i + 1]?.from ?? l.to) }))

/** The TV to the left with room for a phone on the right. */
const BESIDE = { at: 0, x: 1307, y: 560, zoom: 0.7 }
const RIGHT = { x: 1634, y: 530 }
/** In the tall picture the whole TV stands above and the phone below it. */
const ABOVE = shot(0, 960, 540, 0.5625, 380)
const BELOW = { x: 540, y: 1330 }

const order = Object.keys(scenes) as (keyof typeof scenes)[]
const shown = { idea: Idea, "open-room": OpenRoom, "first-game": FirstGame, "play-a-card": PlayACard, "slow-down": SlowDown, "next-game": NextGame }

export function HowToPlay({ sound }: { sound?: string }) {
  const { fps } = useVideoConfig()
  return (
    <AbsoluteFill style={{ background: colour.ink }}>
      {order.map((name, i) => {
        const Scene = shown[name], frames = Math.round((scenes[name].to - scenes[name].at) * fps)
        return (
          <Sequence key={name} name={name} from={Math.round(scenes[name].at * fps)} durationInFrames={frames} premountFor={fps}>
            <Glide first={i === 0} last={i === order.length - 1} frames={frames}><Scene /></Glide>
          </Sequence>
        )
      })}
      <ShutBlind at={plan.shut} address={plan.address} />
      <Captions lines={lines} beside={useTall() ? plan.phoneShownTall : plan.phoneShown} />
      {sound && <Audio src={staticFile(sound)} />}
    </AbsoluteFill>
  )
}

/** The scenes hang side by side on one long wall, and the picture glides from each to the next. Two neighbours overlap for `plan.glide` seconds. */
function Glide({ first, last, frames, children }: { first: boolean; last: boolean; frames: number; children: ReactNode }) {
  const { fps, width } = useVideoConfig()
  const long = plan.glide * fps
  const come = useStep(0, long, AWAY), go = useStep(frames - long, long, AWAY)
  const x = (first ? 0 : 1 - come) - (last ? 0 : go)
  return <AbsoluteFill style={{ background: colour.raised, overflow: "hidden", transform: `translateX(${x * (width + 60)}px)` }}>{children}</AbsoluteFill>
}
const AWAY = Easing.bezier(0.7, 0, 0.2, 1)

function Idea() {
  const camera = useCamera(useTall() ? [shot(0, 560, 560, 1.2, 680), shot(40, 1130, 480, 1.2, 640, 330)] : [{ at: 0, x: 960, y: 540, zoom: 1 }, { at: 60, x: 1150, y: 470, zoom: 1.3, frames: 270 }, { at: 440, x: 960, y: 540, zoom: 1, frames: 60 }])
  return <Tv file="idea-tv.mp4" from={scenes.idea.from} camera={camera} />
}

function OpenRoom() {
  const { fps, width, height } = useVideoConfig()
  // The laptop's picture is 1280 x 800, shown a little wider than the frame's height allows and drifting to the button.
  const camera = useCamera(useTall() ? [shot(0, 400, 400, 1.65, 680), shot(1 * fps, 330, 380, 1.9, 680, 90), shot(3.9 * fps, 440, 400, 1.65, 680, 60)] : [{ at: 0, x: 640, y: 400, zoom: 1.5 }, { at: 1 * fps, x: 520, y: 360, zoom: 1.85, frames: 90 }, { at: 3.9 * fps, x: 700, y: 400, zoom: 1.6, frames: 60 }])
  return (
    <>
      <div style={{ position: "absolute", transformOrigin: "0 0", transform: `translate(${width / 2}px,${height / 2}px) scale(${camera.zoom}) translate(${-camera.x}px,${-camera.y}px)` }}>
        <Video src={staticFile("open-room-laptop.mp4")} muted style={{ width: 1280, height: 800 }} />
      </div>
    </>
  )
}

/** Seconds of the recording. */
const WRONG = 15.42, RIGHT_ANSWER = 20.5

/** One take, from the names to the open blind. The phone in the picture is the one that is being used. */
function FirstGame() {
  const { fps } = useVideoConfig()
  const tall = useTall(), place = tall ? BELOW : RIGHT
  const camera = useCamera(tall ? [
    ABOVE,
    shot(14 * fps, 720, 540, 0.75, 335, 60),
    { ...ABOVE, at: (WRONG + 0.75) * fps, frames: 40 },
    shot((RIGHT_ANSWER - 0.2) * fps, 960, 540, 0.62, 900, 24),
    shot((RIGHT_ANSWER + 1.1) * fps, 1352, 500, 1, 900, 80)
  ] : [
    BESIDE,
    { at: 14 * fps, x: 620, y: 400, zoom: 1.45, frames: 60 },
    { at: (WRONG + 0.75) * fps, x: 960, y: 540, zoom: 1, frames: 40 },
    { ...BESIDE, at: (WRONG + 1.9) * fps, frames: 40 },
    { at: (RIGHT_ANSWER - 0.2) * fps, x: 960, y: 540, zoom: 1, frames: 24 }
  ])
  const leo = useVisit(-1, tall ? WRONG + 1.4 : 14), maya = useVisit(WRONG + 1.9, RIGHT_ANSWER - 0.25)
  return (
    <>
      <Tv file="first-game-tv.mp4" camera={camera} />
      {leo < 1090 && <Phone file="first-game-leo.mp4" name="Leo" ground={colour.bass} x={place.x} y={place.y + leo} />}
      {maya < 1090 && <Phone file="first-game-maya.mp4" name="Maya" ground={colour.melody} x={place.x} y={place.y + maya} />}
      <Slam at={9.1} until={12.7} ground={colour.melody} size={tall ? 78 : 92} tilt={-4} style={tall ? { left: 290, top: 590 } : { left: 370, top: 840 }}>Title 2</Slam>
      <Slam at={9.9} until={12.7} ground={colour.vocals} size={tall ? 78 : 92} tilt={3} style={tall ? { left: 790, top: 590 } : { left: 1000, top: 840 }}>Artist 2</Slam>
      <Slam at={12.8} until={14.3} size={tall ? 160 : 190} style={tall ? { left: 540, top: 420 } : { left: 680, top: 560 }}>Both 5</Slam>
    </>
  )
}

/** One take: Maya has won, somebody presses Play again, the two other games show themselves from the menu, and the next song starts. */
function NextGame() {
  const { fps } = useVideoConfig()
  const frame = useCurrentFrame()
  const tall = useTall()
  const camera = useCamera(tall ? [
    shot(0, 880, 540, 0.66, 760),
    shot(2.3 * fps, 1370, 540, 0.95, 540, 40),
    shot(7.1 * fps, 960, 540, 0.5625, 760, 30),
    shot(9.7 * fps, 1120, 470, 1.24, 680, 190)
  ] : [{ at: 0, x: 960, y: 540, zoom: 1 }, { at: 10.2 * fps, x: 1230, y: 470, zoom: 1.75, frames: 190 }])
  return (
    <>
      <Tv file="next-game-tv.mp4" camera={camera}>
        {/* Covers a warning that only so small a test playlist gets. */}
        {frame >= 253 && frame < 420 && <div style={{ position: "absolute", left: 898, top: 445, width: 652, height: 74, background: "#193037" }} />}
      </Tv>
      <Preview file="timeline" title="Timeline" ground={colour.guitar} at={4.25} until={7.1} tilt={-2} {...(tall ? { x: 430, y: 830, tab: { x: 455, y: 312 } } : { x: 500, y: 700, tab: { x: 1280, y: 300 } })} from={0.4} />
      <Preview file="name-the-year" title="Name the year" ground={colour.drums} at={5.55} until={7.1} tilt={2} {...(tall ? { x: 650, y: 1135, tab: { x: 806, y: 312 } } : { x: 1420, y: 720, tab: { x: 1650, y: 300 } })} from={0.2} />
    </>
  )
}

/** A game that grows out of its button in the menu, and goes back into it. */
function Preview({ file, title, ground, at, until, x, y, tilt, tab, from }: { file: string; title: string; ground: string; at: number; until: number; x: number; y: number; tilt: number; tab: { x: number; y: number }; from: number }) {
  const { fps } = useVideoConfig()
  const frame = useCurrentFrame()
  const tall = useTall()
  const here = useStep(at * fps, 24, Easing.bezier(0.2, 1.25, 0.4, 1)) * (1 - useStep((until - 0.3) * fps, 18, Easing.bezier(0.6, 0, 0.9, 0.4)))
  if (frame < at * fps || frame >= until * fps) return null
  const width = tall ? 800 : 860, height = (width * 9) / 16
  return (
    <div style={{ position: "absolute", left: tab.x + (x - tab.x) * here - width / 2, top: tab.y + (y - tab.y) * here - height / 2, width, height, transform: `rotate(${tilt}deg) scale(${here})`, boxShadow: `0 0 0 10px ${colour.ink}, 0 0 0 15px ${colour.line}` }}>
      <Sequence from={Math.round(at * fps)} layout="none">
        <Video src={staticFile(`${file}-tv.mp4`)} trimBefore={Math.round(from * fps)} muted style={{ width, height }} />
      </Sequence>
      <Label size={54} ground={ground} style={{ left: "50%", top: -58, transform: "translateX(-50%)" }}>{title}</Label>
    </div>
  )
}
