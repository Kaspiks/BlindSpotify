// The 3D stage (Three.js). Built to its own file, builds/stage3d.js, and loaded only by pages that show it.
import type { StageActor, StageHit, StageHitOptions, StageState } from "../live_room/fx/stage/types"
import { Stage } from "./stage"

export { createJammer } from "./jammer"
export { jammerImage } from "./jammer-image"

export type StageOptions = {
  /** Read on every frame. */
  state: () => StageState
  onReady?: () => void
  /** This screen cannot draw the stage, or is far too slow for it. Nothing runs after this. */
  onFallback?: () => void
  /** Camera shake: sideways, up, roll, each about -1 to 1. Called with zeros once it is over. */
  onShake?: (x: number, y: number, turn: number) => void
  /** Middle of the top of each podium, 0 to 1 from the top left, on every frame that shows them. */
  onPodiums?: (places: [number, number][]) => void
}

export type MountedStage = {
  hit: (kind: StageHit, options?: StageHitOptions) => void
  setLabels: (labels: readonly string[] | undefined) => void
  /** Without motion nothing runs between changes: call this after one. */
  redraw: () => void
  dispose: () => void
}

/** Runs the stage on a canvas until `dispose`: stops while the page is hidden, lowers quality when frames take too long. */
export function mountStage(canvas: HTMLCanvasElement, options: StageOptions): MountedStage {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const none: MountedStage = { hit() {}, setLabels() {}, redraw() {}, dispose() {} }
  let stage: Stage
  try {
    stage = new Stage(canvas, still, () => redraw())
  } catch {
    options.onFallback?.()
    return none
  }

  let frame = 0, last = 0, ready = false, over = false, shaking = false
  const pace = new Pace()
  const stop = () => cancelAnimationFrame(frame)
  const giveUp = () => {
    if (over) return
    over = true
    stop()
    options.onFallback?.()
  }
  const paint = (dt: number) => {
    stage.advance(dt, options.state())
    stage.draw()
    const [x, y, turn] = stage.director.jolt
    const shakes = Math.abs(x) + Math.abs(y) > 0.001
    if (shakes) options.onShake?.(x, y, turn)
    else if (shaking) options.onShake?.(0, 0, 0)
    shaking = shakes
    const places = stage.podiumPlaces()
    if (places) options.onPodiums?.(places)
    if (ready) return
    ready = true
    options.onReady?.()
  }
  const redraw = () => {
    if (!still || over) return
    try {
      paint(0.016)
    } catch {
      giveUp()
    }
  }
  const step = (now: number) => {
    const passed = last ? now - last : 16
    last = now
    try {
      paint(Math.min(passed / 1000, 0.05))
    } catch {
      return giveUp()
    }
    const verdict = pace.add(passed)
    if (verdict !== "fine" && !stage.lowerQuality() && verdict === "hopeless") return giveUp()
    frame = requestAnimationFrame(step)
  }
  const start = () => {
    stop()
    last = 0
    pace.reset()
    if (over) return
    if (still) redraw()
    else if (!document.hidden) frame = requestAnimationFrame(step)
  }
  const onHidden = () => (document.hidden ? stop() : start())
  const onLost = (event: Event) => {
    event.preventDefault()
    giveUp()
  }
  const resized = new ResizeObserver(redraw)
  document.addEventListener("visibilitychange", onHidden)
  canvas.addEventListener("webglcontextlost", onLost)
  resized.observe(canvas)
  start()

  return {
    hit: (kind, hit) => {
      stage.hit(kind, hit)
      redraw()
    },
    setLabels: (labels) => {
      stage.setLabels(labels)
      redraw()
    },
    redraw,
    dispose: () => {
      over = true
      stop()
      resized.disconnect()
      document.removeEventListener("visibilitychange", onHidden)
      canvas.removeEventListener("webglcontextlost", onLost)
      stage.dispose()
    }
  }
}

export type MenuStageOptions = { cast?: readonly StageActor[]; scene?: "menu" | "lobby"; onReady?: () => void; onFallback?: () => void }

/** The stage as a living background for a menu page. Fills `element`, which should be positioned; keep a still picture under it for screens that cannot draw it. */
export function mountMenuStage(element: HTMLElement, options: MenuStageOptions = {}) {
  let { cast = [], scene = "menu" } = options
  const canvas = document.createElement("canvas")
  canvas.setAttribute("aria-hidden", "true")
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity 400ms linear"
  element.append(canvas)
  const stage = mountStage(canvas, {
    state: () => ({ scene, levels: () => [0, 0, 0, 0, 0], parts: {}, intensity: 0, cast }),
    onReady: () => {
      canvas.style.opacity = "1"
      options.onReady?.()
    },
    onFallback: () => {
      canvas.remove()
      options.onFallback?.()
    }
  })
  return {
    update: (next: Pick<MenuStageOptions, "cast" | "scene">) => {
      cast = next.cast ?? cast
      scene = next.scene ?? scene
      stage.redraw()
    },
    hit: stage.hit,
    dispose: () => {
      stage.dispose()
      canvas.remove()
    }
  }
}

/** Watches how long frames take. Ignores the first ones, while the graphics card is still warming up. */
class Pace {
  private times: number[] = []
  private skip = 30
  private slowRounds = 0

  reset(): void {
    this.times = []
    this.skip = 30
  }

  add(ms: number): "fine" | "slow" | "hopeless" {
    if (this.skip > 0) {
      this.skip -= 1
      return "fine"
    }
    this.times.push(ms)
    if (this.times.length < 45) return "fine"
    const middle = this.times.sort((a, b) => a - b)[22]!
    this.reset()
    if (middle < 21) return "fine"
    this.slowRounds = middle > 45 ? this.slowRounds + 1 : 0
    return this.slowRounds > 1 ? "hopeless" : "slow"
  }
}
