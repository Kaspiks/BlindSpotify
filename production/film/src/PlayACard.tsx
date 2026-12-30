import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion"
import { colour, Label, shot, useCamera, useStep, useTall, type Shot } from "./look"
import { Phone, Slam, Tv, useVisit } from "./parts"

/** Seconds of the recording: the drums stop, the card lands on the blind, and the drums are back. */
export const OUT = 4.4, CARD = OUT + 0.42, BACK = 11.2
/** Corners in the 1920 x 1080 of the recording, traced from the pictures. */
type Corners = [number, number][]
const SLAT: Corners = [[618, 172], [1868, 262], [1890, 372], [610, 296]]
const BLIND: Corners = [[600, 150], [1870, 262], [1862, 800], [590, 785]]
/** The card lies over the empty place, so the dark leaves it out. */
const LAID: Corners = [[1396, 290], [1642, 294], [1632, 460], [1382, 446]]
const MIDDLE = { x: 1246, y: 276 }, LEAN = 4.3

const points = (c: Corners) => c.map((p) => p.join(",")).join(" ")
const hold = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const

/** Everybody waits for the drop. On the drop the drums are torn off the blind, and fifteen seconds later they crash back in. */
export function PlayACard() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const f = (s: number) => Math.round(s * fps)
  const tall = useTall()
  const shots: Shot[] = tall ? [
    shot(0, 1000, 540, 1.1, 690),
    shot(f(0.3), 1130, 440, 1.2, 600, 110),
    shot(f(2.3), 960, 540, 0.5625, 380, 30),
    shot(f(OUT) + 2, 1240, 480, 0.84, 640, 12),
    shot(f(OUT + 1.6), 1180, 440, 0.96, 620, 150),
    shot(f(BACK) - 12, 1200, 480, 0.84, 640, 12)
  ] : [
    { at: 0, x: 960, y: 540, zoom: 1 },
    { at: f(0.3), x: 1200, y: 420, zoom: 1.3, frames: 110 },
    { at: f(2.3), x: 1307, y: 560, zoom: 0.7, frames: 30 },
    { at: f(OUT) + 2, x: 1010, y: 520, zoom: 1.04, frames: 12 },
    { at: f(OUT + 1.6), x: 1180, y: 430, zoom: 1.28, frames: 150 },
    { at: f(BACK) - 12, x: 960, y: 540, zoom: 1, frames: 12 }
  ]
  const camera = useCamera(shots)
  const shaken = shake(frame - f(OUT), 26) + shake(frame - f(BACK), 40)
  const alone = useStep(f(0.6), 24) * (1 - useStep(f(2.3), 20))
  const gone = frame >= f(OUT) && frame < f(BACK)
  const gloom = useStep(f(OUT), 10) * (frame < f(BACK) ? 1 : 0)
  const maya = useVisit(2.3, OUT + 0.02)
  return (
    <AbsoluteFill style={{ background: colour.raised, overflow: "hidden", transform: `translate(${shaken * 0.6}px,${shaken}px) rotate(${shaken * 0.03}deg) scale(${1 + Math.abs(shaken) * 0.0028})` }}>
      <Tv file="play-a-card-tv.mp4" camera={camera}>
        <svg width={1920} height={1080} style={{ position: "absolute" }}>
          <defs>
            <filter id="soft"><feGaussianBlur stdDeviation={7} /></filter>
            <mask id="slat"><rect width={1920} height={1080} fill="white" /><polygon points={points(SLAT)} fill="black" filter="url(#soft)" /></mask>
            <mask id="blind"><rect width={1920} height={1080} fill="white" /><polygon points={points(BLIND)} fill="black" filter="url(#soft)" /></mask>
            <mask id="laid"><rect width={1920} height={1080} fill="white" />{frame >= f(CARD) - 6 && <polygon points={points(LAID)} fill="black" />}</mask>
          </defs>
          <rect width={1920} height={1080} fill={colour.ink} opacity={alone * 0.68} mask="url(#slat)" />
          <rect width={1920} height={1080} fill={colour.ink} opacity={gloom * 0.55} mask="url(#blind)" />
          {gone && (
            <g mask="url(#laid)">
              <polygon points={points(SLAT)} fill="#05100f" stroke={colour.ink} strokeWidth={6} strokeLinejoin="round" />
              {/* What is left of the fittings at both ends. */}
              <polygon points="626,178 668,181 650,204 676,232 640,252 664,292 616,290" fill={colour.drums} stroke={colour.ink} strokeWidth={5} strokeLinejoin="round" />
              <polygon points="1862,266 1884,368 1836,364 1850,338 1822,318 1846,296 1828,264" fill={colour.drums} stroke={colour.ink} strokeWidth={5} strokeLinejoin="round" />
            </g>
          )}
        </svg>
        <Hole f={f} frame={frame} />
        <TornSlat second={frame / fps} />
      </Tv>
      <Burst since={(frame - f(OUT)) / fps} camera={camera} />
      <Burst since={(frame - f(BACK)) / fps} camera={camera} />
      {maya < 1090 && <Phone file="play-a-card-maya.mp4" name="Maya" ground={colour.melody} x={tall ? 540 : 1634} y={(tall ? 1330 : 530) + maya} />}
      <Slam at={BACK + 0.08} until={12.9} ground={colour.drums} size={tall ? 165 : 230} tilt={-5} style={tall ? { left: 540, top: 1130 } : { left: 960, top: 640 }}>Drums!</Slam>
    </AbsoluteFill>
  )
}

/** A knock that dies away. */
const shake = (frames: number, size: number) => (frames < 0 || frames > 40 ? 0 : size * Math.exp(-frames / 9) * Math.cos(frames * 1.25))

/** What stands in the empty place: first the news, then the fifteen seconds running out fast. */
function Hole({ f, frame }: { f: (s: number) => number; frame: number }) {
  const land = useStep(f(OUT + 0.62), 16, Easing.bezier(0.2, 1.5, 0.4, 1))
  if (frame < f(OUT + 0.62) || frame >= f(BACK) - 13) return null
  const left = Math.ceil(interpolate(frame, [f(8.4), f(BACK) - 14], [15, 0.01], { ...hold, easing: Easing.in(Easing.quad) }))
  return (
    <Label size={78} ground={colour.daylight} style={{ left: 1010, top: 252, transform: `translate(-50%,-50%) rotate(${LEAN}deg) scale(${interpolate(land, [0, 1], [2.2, 1])})` }}>
      {frame < f(7.9) ? "No drums" : `${left} seconds`}
    </Label>
  )
}

/** The slat itself: a still of the last moment it hung there. It springs at one end, tumbles past the viewer, and is later slammed back. */
function TornSlat({ second }: { second: number }) {
  const t = second - OUT, home = second - BACK
  let move: string | null = null
  if (t >= 0 && t < 1.15) {
    const spring = interpolate(t, [0, 0.1], [0, 1], hold), fly = Math.max(0, t - 0.1)
    const x = -260 * fly, y = 46 * spring - 620 * fly + 2100 * fly * fly
    move = `translate(${x}px,${y}px) rotate(${-7 * spring - 215 * fly}deg) scale(${1 + 0.95 * fly})`
  } else if (home >= -0.2 && home < 0) {
    const go = (home + 0.2) / 0.2, rest = 1 - go * go
    move = `translate(${120 * rest}px,${-760 * rest}px) rotate(${22 * rest}deg) scale(${1 + 1.1 * rest})`
  }
  if (!move) return null
  return (
    <div style={{ position: "absolute", width: 1920, height: 1080, transformOrigin: `${MIDDLE.x}px ${MIDDLE.y}px`, transform: move, filter: `drop-shadow(0 18px 0 ${colour.ink}99)` }}>
      <Img src={staticFile("drums-slat.png")} style={{ width: 1920, height: 1080, clipPath: `polygon(${SLAT.map(([x, y]) => `${x}px ${y}px`).join(",")})` }} />
    </div>
  )
}

/** Hard rays and one bright picture where the slat was hit. */
function Burst({ since, camera }: { since: number; camera: Shot }) {
  const { width, height } = useVideoConfig()
  if (since < 0 || since > 0.45) return null
  const go = interpolate(since, [0, 0.45], [0, 1], { easing: Easing.out(Easing.cubic) })
  const x = width / 2 + (MIDDLE.x - camera.x) * camera.zoom, y = height / 2 + (MIDDLE.y - camera.y) * camera.zoom
  return (
    <svg width={width} height={height} style={{ position: "absolute" }}>
      <rect width={width} height={height} fill={colour.daylight} opacity={interpolate(since, [0, 0.12], [0.55, 0], hold)} />
      {Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.07, from = 180 + go * 700, to = from + (1 - go) * (i % 2 ? 420 : 260), w = 16 * (1 - go) + 2
        return <line key={i} x1={x + Math.cos(a) * from * 1.5} y1={y + Math.sin(a) * from} x2={x + Math.cos(a) * to * 1.5} y2={y + Math.sin(a) * to} stroke={i % 2 ? colour.bass : colour.drums} strokeWidth={w} strokeLinecap="square" />
      })}
    </svg>
  )
}
