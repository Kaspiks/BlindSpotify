import { useEffect, useRef } from "react"
import type { mountStage, MountedStage } from "../../../stage3d"
import type { StageHit, StageHitOptions, StageState } from "./types"
import { shaken } from "./useStage"

export type StageCanvasProps = Omit<StageState, "parts" | "intensity"> &
  Partial<Pick<StageState, "parts" | "intensity">> & {
    className?: string
    onReady?: () => void
    /** The 3D stage could not be loaded or drawn, or is too slow here: show the CSS slats instead. */
    onFallback?: () => void
  }

let current: MountedStage | null = null

/** Shake, sparks and flashes at a place on the screen. Does nothing while there is no stage. */
export function stageHit(kind: StageHit, options?: StageHitOptions): void {
  current?.hit(kind, options)
}

/** The 3D code is a file of its own, so phones never download it. The page says where it is. */
async function load(): Promise<{ mountStage: typeof mountStage }> {
  const url = document.querySelector<HTMLMetaElement>('meta[name="stage3d"]')?.content
  if (!url) throw new Error("no stage3d on this page")
  return import(url)
}

/** The 3D place the TV game is played in. Opaque: it draws the whole background. */
export function StageCanvas({ className, onReady, onFallback, labels, parts = {}, intensity = 0, ...rest }: StageCanvasProps) {
  const holderRef = useRef<HTMLDivElement>(null)
  const latest = useRef({ state: { ...rest, parts, intensity }, onReady, onFallback })
  latest.current = { state: { ...rest, parts, intensity }, onReady, onFallback }
  const stageRef = useRef<MountedStage | null>(null)
  const names = labels?.join("\n") ?? ""
  const namesRef = useRef(names)
  namesRef.current = names

  useEffect(() => {
    let left = false
    const holder = holderRef.current!
    // A canvas that has lost its stage cannot be used again, so every start gets a new one.
    const canvas = document.createElement("canvas")
    canvas.style.cssText = "display:block;width:100%;height:100%"
    holder.append(canvas)

    Promise.all([load(), document.fonts.load("900 expanded 100px Anybody").catch(() => [])])
      .then(([stage3d]) => {
        if (left) return
        const stage = stage3d.mountStage(canvas, {
          state: () => latest.current.state,
          onReady: () => latest.current.onReady?.(),
          onFallback: () => {
            canvas.style.visibility = "hidden"
            latest.current.onFallback?.()
          },
          onShake: (x, y, turn) => {
            for (const el of shaken) el.style.transform = x || y ? `translate(${(x * 1.1).toFixed(3)}vw, ${(y * 0.9).toFixed(3)}vw) rotate(${(turn * 0.45).toFixed(3)}deg)` : ""
          },
          onPodiums: (places) => showPodiums(holder.parentElement, places)
        })
        stage.setLabels(namesRef.current ? namesRef.current.split("\n") : undefined)
        current = stageRef.current = stage
      })
      .catch(() => {
        if (!left) latest.current.onFallback?.()
      })

    return () => {
      left = true
      if (current === stageRef.current) current = null
      stageRef.current?.dispose()
      stageRef.current = null
      for (const el of shaken) el.style.transform = ""
      canvas.remove()
    }
  }, [])

  useEffect(() => {
    stageRef.current?.setLabels(names ? names.split("\n") : undefined)
  }, [names])

  // Without motion nothing runs between changes, so each change is drawn once.
  const picture = JSON.stringify([rest.scene, parts, rest.cast, rest.cover])
  useEffect(() => {
    stageRef.current?.redraw()
  }, [picture])

  return <div ref={holderRef} className={className} aria-hidden="true" />
}

/** Lets the page put names on the podiums: --podium-1-x and so on, in percent of the stage. */
function showPodiums(el: HTMLElement | null, places: [number, number][]): void {
  places.forEach(([x, y], i) => {
    el?.style.setProperty(`--podium-${i + 1}-x`, `${(x * 100).toFixed(2)}%`)
    el?.style.setProperty(`--podium-${i + 1}-y`, `${(y * 100).toFixed(2)}%`)
  })
}
