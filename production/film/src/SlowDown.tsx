import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion"
import { colour, useCamera } from "./look"
import { Slam, Tv } from "./parts"

/** Second of the recording at which the song begins to drag. */
export const SLOW = 1.22

/** The song drags, and the picture with it: it sways and sees double. */
export function SlowDown() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const camera = useCamera([{ at: 0, x: 960, y: 540, zoom: 1 }, { at: SLOW * fps, x: 1240, y: 420, zoom: 1.34, frames: 200 }])
  const since = Math.max(0, frame / fps - SLOW)
  const drunk = interpolate(since, [0.3, 1.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  const sway = Math.sin(since * 1.5) * drunk
  const swaying = { ...camera, x: camera.x + sway * 34, zoom: camera.zoom * (1 + 0.05 * drunk) }
  return (
    <AbsoluteFill style={{ background: colour.ink, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `rotate(${sway * 2.6}deg)` }}>
        <Tv file="slow-down-tv.mp4" camera={swaying} />
        {drunk > 0 && (
          <AbsoluteFill style={{ opacity: 0.34 * drunk, transform: `translate(${-26 * drunk + sway * 22}px,${12 * drunk}px)` }}>
            <Tv file="slow-down-tv.mp4" camera={swaying} />
          </AbsoluteFill>
        )}
      </AbsoluteFill>
      <Slam at={SLOW + 1.3} until={6.9} ground={colour.melody} size={150} tilt={-4 + sway * 3} style={{ left: 620, top: 730 }}>Sloooow</Slam>
    </AbsoluteFill>
  )
}
