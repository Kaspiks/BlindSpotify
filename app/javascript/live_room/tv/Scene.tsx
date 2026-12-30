import { useRef, type CSSProperties } from "react"
import { StageCanvas, type StagePart, type StageScene, type useStage } from "../fx"
import type { StageCanvasProps } from "../fx/stage/StageCanvas"
import { SLATS } from "../ui"
import { STEM_NAMES, stemLevel, type Mix, type Stem } from "./cards"
import { useFrames, type Levels } from "./useLevels"

type Props = {
  cast: StageCanvasProps["cast"]
  scene: StageScene
  stage: ReturnType<typeof useStage>
  levels: Levels
  playing: boolean
  /** Parts of the song now playing; empty when it is not split. */
  stems: Stem[]
  mix: Mix
  intensity: number
}

const NAMES = SLATS.map((stem) => STEM_NAMES[stem])

/** The place behind everything: the lit blind. Drawn in 3D, or with plain CSS where that does not run. */
export function Scene({ cast, scene, stage, levels, playing, stems, mix, intensity }: Props) {
  const parts: Partial<Record<Stem, StagePart>> = {}
  if (stems.length) {
    for (const stem of SLATS) {
      const level = stems.includes(stem) ? stemLevel(stem, mix) : 0
      parts[stem] = level === 0 ? "off" : level > 1 ? "boost" : "on"
    }
  }

  return (
    <>
      <StageCanvas
        className="tv-canvas"
        scene={scene}
        levels={levels}
        parts={parts}
        labels={stems.length ? NAMES : undefined}
        intensity={intensity}
        cast={cast}
        onReady={stage.onReady}
        onFallback={stage.onFallback}
      />
      {stage.supported === false ? <FlatBlind scene={scene} levels={levels} playing={playing} parts={parts} named={stems.length > 0} /> : null}
      {scene === "guess" || scene === "steal" ? <PartList stems={stems} parts={parts} /> : null}
    </>
  )
}

/** The parts and what cards did to them, for screen readers: on the stage they are only painted. */
function PartList({ stems, parts }: { stems: Stem[]; parts: Partial<Record<Stem, StagePart>> }) {
  if (!stems.length) return null
  return (
    <ul className="sr-only" aria-label="Parts of the song">
      {SLATS.map((stem) => (
        <li key={stem} data-part={stem} data-state={parts[stem]}>
          {STEM_NAMES[stem]}
          {parts[stem] === "off" ? ", out" : parts[stem] === "boost" ? ", louder" : null}
        </li>
      ))}
    </ul>
  )
}

/** Five slats that tilt with their part of the song and let the light behind them through. */
function FlatBlind({
  scene,
  levels,
  playing,
  parts,
  named
}: {
  scene: StageScene
  levels: Levels
  playing: boolean
  parts: Partial<Record<Stem, StagePart>>
  named: boolean
}) {
  const slats = useRef<(HTMLElement | null)[]>([])
  useFrames(playing, () => {
    const now = levels()
    slats.current.forEach((slat, i) => {
      if (slat) slat.style.transform = `rotateX(${(-8 - now[i]! * 52).toFixed(1)}deg)`
    })
  })

  return (
    <div className="tv-flat" data-scene={scene} aria-hidden="true">
      <div className="tv-flat-blind">
        {SLATS.map((stem, i) => (
          <div key={stem} className="tv-flat-row" data-part={stem} data-state={parts[stem] ?? "on"} style={{ "--i": i } as CSSProperties}>
            <span
              data-slat
              ref={(el) => {
                slats.current[i] = el
              }}
            >
              {named ? STEM_NAMES[stem] : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
