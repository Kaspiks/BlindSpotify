import { Group, LinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera, type Texture } from "three"
import type { StageActor, StageCover, StageMood } from "../live_room/fx/stage/types"
import type { Cone, Director } from "./director"
import { roundedBox } from "./geometry"
import { createJammer } from "./jammer"
import { clamp, lerp } from "./math"
import { PODIUM_Z, PODIUMS } from "./set"

type Figure = { jammer: ReturnType<typeof createJammer>; mood: StageMood | undefined; here: Vector3; goal: Vector3; tall: number; goalTall: number; age: number; podium: number; active: boolean }

/** Where the ray through a place on the screen meets the plane at height `y` (or, when that is behind the frame, the plane z = `nearest`). */
export function onFloor(camera: PerspectiveCamera, x: number, y: number, floor = 0, nearest = 1.6): Vector3 {
  const ray = new Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position)
  const k = ray.y < -1e-4 ? (floor - camera.position.y) / ray.y : Infinity
  const at = camera.position.clone().addScaledVector(ray, k)
  if (Number.isFinite(k) && at.z >= nearest) return at
  const level = camera.position.clone().addScaledVector(ray, (nearest - camera.position.z) / ray.z)
  level.y = floor
  return level
}

/** The players. They are placed by where they should be on the screen, seen from where the camera comes to rest. */
export class Actors {
  readonly group = new Group()
  private readonly figures = new Map<string, Figure>()

  /** `rest` is the camera as it will stand in this scene. */
  set(cast: readonly StageActor[], rest: PerspectiveCamera, still: boolean): void {
    const wanted = new Set(cast.map((a) => a.seed))
    for (const [seed, f] of this.figures) {
      if (wanted.has(seed)) continue
      this.group.remove(f.jammer.group)
      f.jammer.dispose()
      this.figures.delete(seed)
    }
    for (const actor of cast) {
      let f = this.figures.get(actor.seed)
      if (!f) {
        const jammer = createJammer(actor.seed)
        f = { jammer, mood: undefined, here: new Vector3(), goal: new Vector3(), tall: 0, goalTall: 0, age: 0, podium: -1, active: false }
        this.figures.set(actor.seed, f)
        this.group.add(jammer.group)
      }
      const { spot } = actor
      const before = f.goal.clone()
      if (typeof spot === "string") {
        f.podium = Number(spot.at(-1)) - 1
        const p = PODIUMS[f.podium]!
        f.goal.set(p.x, p.tall + 0.04, PODIUM_Z)
        f.goalTall = [3.1, 2.7, 2.6][f.podium]!
      } else {
        f.podium = -1
        f.goal.copy(onFloor(rest, spot.x, spot.y))
        // How tall one unit is on the screen at that place.
        const foot = f.goal.clone().project(rest).y, head = f.goal.clone().setY(1).project(rest).y
        f.goalTall = clamp((spot.size * 2) / Math.max(1e-3, head - foot), 0.4, 9)
      }
      f.active = !!actor.active
      const far = f.tall === 0 || (f.podium >= 0 && before.distanceTo(f.goal) > 1) || still
      if (far) {
        f.here.copy(f.goal)
        f.tall = f.goalTall
        f.age = still ? 9 : 0
      }
      if (actor.mood && actor.mood !== f.mood) f.jammer.setMood((f.mood = actor.mood))
    }
  }

  update(dt: number, d: Director, eye: Vector3, beat: number): void {
    const k = 1 - Math.exp(-dt * 9)
    for (const f of this.figures.values()) {
      f.age += dt
      f.here.lerp(f.goal, k)
      f.tall = lerp(f.tall, f.goalTall, k)
      const { group } = f.jammer
      // Drops in from above, squashes on landing and springs back.
      const fall = clamp(f.age / 0.34), land = Math.max(0, f.age - 0.34)
      const squash = land > 0 ? Math.exp(-land * 7) * Math.cos(land * 22) * 0.22 : -0.1 * (1 - fall)
      const lift = f.podium >= 0 ? (d.podiums[f.podium]! - 1) * (PODIUMS[f.podium]!.tall + 0.2) : 0
      group.position.set(f.here.x, f.here.y + lift + (1 - fall * fall) * f.tall * 1.6, f.here.z)
      group.scale.set(f.tall * (1 + squash * 0.6), f.tall * (1 - squash), f.tall * (1 + squash * 0.6))
      group.rotation.y = Math.atan2(eye.x - f.here.x, eye.z - f.here.z) * 0.8
      f.jammer.update(dt, f.active ? beat : beat * 0.6)
    }
  }

  /** The light on the player whose turn it is. */
  spotlight(d: Director): Cone | null {
    const f = [...this.figures.values()].find((x) => x.active)
    if (!f || f.podium >= 0) return null
    const alarm = d.look.alarm
    return { from: [f.here.x - 2.5, 12, f.here.z + 1.5], to: [f.here.x, 0, f.here.z], wide: f.tall * 0.52, colour: [1, lerp(0.93, 0.25, alarm), lerp(0.8, 0.12, alarm)], power: 0.17 + alarm * 0.05,
      // The face is lit from the front, warm in every scene, so it can be read from the sofa; the red stays on the edges.
      lamp: { at: [f.here.x - 1.5, f.tall * 1.15 + 1, f.here.z + 11], aim: [f.here.x, f.tall * 0.52, f.here.z], colour: [1, 0.9, 0.78], strength: lerp(3.4, 6.2, alarm) } }
  }

  dispose(): void {
    this.figures.forEach((f) => f.jammer.dispose())
    this.figures.clear()
  }
}

/** The cover of the song: a framed print that comes flying through the open blind and stops in front of it. */
export class Cover {
  readonly group = new Group()
  private readonly frame = new Mesh(roundedBox(1.1, 1.1, 0.06, 0.02), new MeshStandardMaterial({ color: 0xf4f6f2, roughness: 0.6 }))
  private readonly print = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0xffffff }))
  private url = ""
  private texture: Texture | null = null
  private age = 0
  private spot: StageCover | null = null

  constructor(private readonly onLoad: () => void) {
    this.frame.castShadow = true
    this.print.position.z = 0.034
    this.print.material.toneMapped = false
    this.group.add(this.frame, this.print)
    this.group.visible = false
  }

  set(cover: StageCover | undefined): void {
    this.spot = cover ?? null
    if (!cover || cover.url === this.url) return
    this.url = cover.url
    this.drop()
    new TextureLoader().setCrossOrigin("anonymous").load(cover.url, (texture) => {
      if (cover.url !== this.url) return texture.dispose()
      texture.colorSpace = SRGBColorSpace
      texture.anisotropy = 4
      texture.minFilter = LinearFilter
      texture.generateMipmaps = false
      this.texture = texture
      this.print.material.map = texture
      this.print.material.needsUpdate = true
      this.onLoad()
    })
  }

  /** `opened` is the time since the slats flew open; negative while they are shut. */
  update(dt: number, opened: number, rest: PerspectiveCamera, still: boolean): void {
    const show = !!this.spot && !!this.texture && opened > 0
    this.group.visible = show
    if (!show) {
      this.age = 0
      return
    }
    this.age = still ? 9 : this.age + dt
    const spot = this.spot!
    const z = 3.2
    const ray = new Vector3(spot.x * 2 - 1, 1 - spot.y * 2, 0.5).unproject(rest).sub(rest.position)
    const goal = rest.position.clone().addScaledVector(ray, (z - rest.position.z) / ray.z)
    const up = goal.clone().setY(goal.y + 1).project(rest).y - goal.clone().project(rest).y
    const tall = (spot.size * 2) / up / 1.1
    // Fast out of the light, then it swings and settles.
    const k = 1 - Math.exp(-this.age * 6.5), swing = Math.exp(-this.age * 3.6)
    this.group.position.set(goal.x * k, lerp(4.1, goal.y, k) + Math.sin(k * Math.PI) * 0.8, lerp(-1.2, z, k))
    this.group.rotation.set(Math.sin(this.age * 9) * swing * 0.35, (1 - k) * 5 + Math.sin(this.age * 7) * swing * 0.3 + 0.10, 0.075 + swing * 0.5 * Math.cos(this.age * 8))
    this.group.scale.setScalar(tall * (0.25 + 0.75 * k))
  }

  dispose(): void {
    this.drop()
    for (const mesh of [this.frame, this.print]) {
      mesh.geometry.dispose()
      ;(mesh.material as MeshBasicMaterial).dispose()
    }
  }

  private drop(): void {
    this.texture?.dispose()
    this.texture = null
    this.print.material.map = null
  }
}
