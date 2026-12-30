import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from "remotion"
import { Video } from "@remotion/media"
import type { ReactNode } from "react"
import { colour, useCamera } from "./look"
import { PlayACard } from "./PlayACard"
import { Captions, Phone, ShutBlind, Slam, Tv, useVisit, type Line } from "./parts"
import plan from "./plan.json"

export const SECONDS = plan.seconds
const { scenes } = plan
const lengths = plan.lengths as Record<string, number>

/** Every line of the voice as a caption, from its first word to the next line. */
const lines: Line[] = plan.voice.flatMap((v) => {
  const said = v.lines as [number, string][]
  return said.map(([from, text], i) => ({ from: v.at + from, to: v.at + (said[i + 1]?.[0] ?? lengths[v.id]!), text, who: v.id.endsWith("-l") ? ("laura" as const) : ("callum" as const) }))
}).map((l, i, all) => ({ ...l, to: Math.min(l.to, all[i + 1]?.from ?? l.to) }))

/** The TV to the left with room for a phone on the right. */
const BESIDE = { at: 0, x: 1307, y: 560, zoom: 0.7 }
const RIGHT = { x: 1634, y: 530 }

export function HowToPlay({ sound }: { sound?: string }) {
  const { fps } = useVideoConfig()
  const scene = (name: keyof typeof scenes, children: ReactNode) => (
    <Sequence key={name} name={name} from={Math.round(scenes[name].at * fps)} durationInFrames={Math.round((scenes[name].to - scenes[name].at) * fps)} premountFor={fps}>
      <AbsoluteFill style={{ background: colour.raised, overflow: "hidden" }}>{children}</AbsoluteFill>
    </Sequence>
  )
  return (
    <AbsoluteFill style={{ background: colour.ink }}>
      {scene("idea", <Idea />)}
      {scene("open-room", <OpenRoom />)}
      {scene("join", <Join />)}
      {scene("round", <Round />)}
      {scene("steal", <Steal />)}
      {scene("play-a-card", <PlayACard grab={3.5} out={4.4} seconds={11.5} fade={false} captions={[]} drums={[[655, 186], [1860, 276], [1882, 364], [645, 290]]} blind={[[640, 165], [1858, 270], [1850, 790], [606, 775]]} />)}
      {scene("timeline", <Years file="timeline" title="Timeline" ground={colour.guitar} />)}
      {scene("name-the-year", <Years file="name-the-year" title="Name the year" ground={colour.drums} />)}
      {scene("win", <Win />)}
      {scene("last", <Last />)}
      <ShutBlind at={plan.shut} address={plan.address} />
      <Captions lines={lines} beside={plan.phoneShown} />
      {sound && <Audio src={staticFile(sound)} />}
    </AbsoluteFill>
  )
}

function Idea() {
  const camera = useCamera([{ at: 0, x: 960, y: 540, zoom: 1 }, { at: 60, x: 1150, y: 470, zoom: 1.3, frames: 270 }, { at: 440, x: 960, y: 540, zoom: 1, frames: 60 }])
  return <Tv file="idea-tv.mp4" from={scenes.idea.from} camera={camera} />
}

function OpenRoom() {
  const { fps } = useVideoConfig()
  // The laptop's picture is 1280 x 800, shown a little wider than the frame's height allows and drifting to the button.
  const camera = useCamera([{ at: 0, x: 640, y: 400, zoom: 1.5 }, { at: 1 * fps, x: 520, y: 360, zoom: 1.85, frames: 90 }, { at: 3.9 * fps, x: 700, y: 400, zoom: 1.6, frames: 60 }])
  return (
    <>
      <div style={{ position: "absolute", transformOrigin: "0 0", transform: `translate(960px,540px) scale(${camera.zoom}) translate(${-camera.x}px,${-camera.y}px)` }}>
        <Video src={staticFile("open-room-laptop.mp4")} muted style={{ width: 1280, height: 800 }} />
      </div>
    </>
  )
}

function Join() {
  const camera = useCamera([{ ...BESIDE }, { at: 200, x: 1220, y: 640, zoom: 0.86, frames: 50 }])
  const y = useVisit(0.1, 5.2)
  return (
    <>
      <Tv file="join-tv.mp4" camera={camera} />
      <Phone file="join-leo.mp4" name="Leo" ground={colour.bass} x={RIGHT.x} y={RIGHT.y + y} />
    </>
  )
}

function Round() {
  const { fps } = useVideoConfig()
  const camera = useCamera([{ at: 0, x: 960, y: 540, zoom: 1 }, { ...BESIDE, at: 0.3 * fps }])
  const leo = useVisit(0.5, 7.5)
  return (
    <>
      <Tv file="round-tv.mp4" camera={camera} />
      {leo < 1090 && <Phone file="round-leo.mp4" name="Leo" ground={colour.bass} x={RIGHT.x} y={RIGHT.y + leo} />}
      <Slam at={1.6} until={5.2} ground={colour.melody} size={92} tilt={-4} style={{ left: 370, top: 840 }}>Title 2</Slam>
      <Slam at={2.4} until={5.2} ground={colour.vocals} size={92} tilt={3} style={{ left: 1000, top: 840 }}>Artist 2</Slam>
      <Slam at={5.3} until={6.9} size={190} style={{ left: 680, top: 560 }}>Both 5</Slam>
    </>
  )
}

/** Close on Leo for "Nope", beside Maya's phone for the steal, and the whole TV when the blind opens. */
function Steal() {
  const { fps } = useVideoConfig()
  const camera = useCamera([{ at: 0, x: 620, y: 400, zoom: 1.45 }, { at: 1.75 * fps, x: 960, y: 540, zoom: 1, frames: 26 }, { ...BESIDE, at: 3.1 * fps, frames: 30 }, { at: 6.1 * fps, x: 960, y: 540, zoom: 1, frames: 18 }])
  const maya = useVisit(3, 6)
  const from = scenes.steal.from
  return (
    <>
      <Tv file="round-tv.mp4" from={from} camera={camera} />
      {maya < 1090 && <Phone file="round-maya.mp4" from={from} name="Maya" ground={colour.melody} x={RIGHT.x} y={RIGHT.y + maya} />}
    </>
  )
}

function Years({ file, title, ground }: { file: "timeline" | "name-the-year"; title: string; ground: string }) {
  const from = scenes[file].from
  return (
    <>
      <Tv file={`${file}-tv.mp4`} from={from} camera={BESIDE} />
      <Phone file={`${file}-maya.mp4`} from={from} name="Maya" ground={colour.melody} x={RIGHT.x} y={RIGHT.y} />
      <Slam at={0.15} until={9} ground={ground} size={84} style={{ left: 680, top: 100 }}>{title}</Slam>
    </>
  )
}

function Win() {
  const camera = useCamera([{ at: 0, x: 960, y: 540, zoom: 1 }, { at: 0, x: 1000, y: 470, zoom: 1.15, frames: 120 }])
  return <Tv file="round-tv.mp4" from={scenes.win.from} camera={camera} />
}

function Last() {
  const camera = useCamera([{ at: 0, x: 960, y: 540, zoom: 1 }, { at: 0, x: 1230, y: 470, zoom: 1.75, frames: 240 }])
  return <Tv file="last-tv.mp4" from={scenes.last.from} camera={camera} />
}
