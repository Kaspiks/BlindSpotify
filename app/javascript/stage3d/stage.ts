import { Color, Fog, HalfFloatType, Mesh, NoToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type Material, type Texture } from "three"
import type { StageHit, StageHitOptions, StageScene, StageState } from "../live_room/fx/stage/types"
import { Actors, Cover } from "./actors"
import { Bits } from "./bits"
import { Coins } from "./coins"
import { Director, LOOKS, SLAT_COLOURS, type Look } from "./director"
import { Lights, studio } from "./lights"
import type { Vec3 } from "./math"
import { Post } from "./post"
import { PODIUMS, PODIUM_Z, StageSet } from "./set"
import { sharedSlatParts, Slat } from "./slats"

/** Sharpness goes first, then shadows, then the glow. */
const QUALITY = [
  { scale: 1, samples: 4, mirror: 0.5, shadows: true, glow: true },
  { scale: 0.8, samples: 4, mirror: 0.4, shadows: true, glow: true },
  { scale: 0.62, samples: 2, mirror: 0.3, shadows: true, glow: true },
  { scale: 0.62, samples: 2, mirror: 0.3, shadows: false, glow: true },
  { scale: 0.5, samples: 0, mirror: 0.25, shadows: false, glow: false }
] as const

export class Stage {
  readonly director: Director
  quality = 0
  /** Most pixels drawn, whatever the screen has. */
  mostPixels = 1920 * 1080
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(36, 16 / 9, 0.5, 120)
  /** The camera as it will stand once it has arrived: players are placed with it. */
  private readonly rest = new PerspectiveCamera(36, 16 / 9, 0.5, 120)
  private readonly below = new PerspectiveCamera(36, 16 / 9, 0.5, 120)
  private readonly mirror = new WebGLRenderTarget(1, 1, { type: HalfFloatType })
  private readonly post: Post
  private readonly set = new StageSet()
  private readonly lights = new Lights()
  private readonly slats: Slat[]
  private readonly bits: Bits
  private readonly actors = new Actors()
  private readonly cover: Cover
  private readonly coins = new Coins()
  private readonly room: Texture
  private readonly size = { width: 0, height: 0, outW: 0, outH: 0 }
  private castKey = ""
  private scenery: StageScene = "loading"
  private aspect = 16 / 9

  /** Throws where WebGL2 is missing. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly still: boolean, onLoad: () => void = () => {}) {
    const renderer = (this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: "high-performance" }))
    renderer.toneMapping = NoToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    this.director = new Director(still)
    this.post = new Post(renderer)
    this.room = studio(renderer)
    this.scene.environment = this.room
    this.scene.background = new Color(0.003, 0.009, 0.012)
    this.scene.fog = new Fog(new Color(0.004, 0.013, 0.017), 23, 70)
    const parts = sharedSlatParts()
    this.slats = SLAT_COLOURS.map((c, i) => new Slat(i, c, parts))
    this.bits = new Bits(this.post.rays)
    this.cover = new Cover(onLoad)
    this.scene.add(this.set.group, this.lights.group, ...this.slats.map((s) => s.group), this.bits.confetti, this.bits.sparks, this.bits.dust, this.actors.group, this.cover.group, this.coins.group)
    this.set.floorUniforms.uMirrored.value = this.mirror.texture
  }

  setLabels(labels: readonly string[] | undefined): void {
    this.slats.forEach((s, i) => s.setLabel(labels?.[i]))
  }

  /** Returns false when this was already the lowest step. */
  lowerQuality(): boolean {
    if (this.quality >= QUALITY.length - 1) return false
    this.quality += 1
    this.size.width = 0
    return true
  }

  advance(dt: number, state: StageState): void {
    const { director: d } = this
    d.step(dt, state)
    this.fit()
    this.scenery = state.scene
    this.aim(this.rest, LOOKS[state.scene], null)
    const cast = state.cast ?? []
    const key = JSON.stringify([state.scene, this.aspect.toFixed(3), cast])
    if (key !== this.castKey) {
      this.castKey = key
      this.actors.set(cast, this.rest, this.still)
    }
    this.cover.set(state.cover)
    this.aim(this.camera, d.look, d)
    this.actors.update(dt, d, this.camera.position, d.slats[0]!.level)
    this.coins.update(dt, this.camera)
    this.cover.update(dt, state.scene === "reveal" ? d.opened : -1, this.rest, this.still)
  }

  /** The place on the screen is 0 to 1 from the top left; the hit happens a little in front of the blind there. */
  hit(kind: StageHit, { x = 0.5, y = 0.6, colour, size = 0.12 }: StageHitOptions = {}): void {
    if (kind === "coins-clear") return this.coins.clear(this.still)
    if (kind === "coin") this.coins.add(x, y, size, colour ?? "#ffc52e", this.still)
    const ray = new Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(this.camera).sub(this.camera.position)
    const at = this.camera.position.clone().addScaledVector(ray, (3 - this.camera.position.z) / ray.z)
    if (kind === "coin") at.copy(this.camera.position).addScaledVector(ray, 9 / ray.length())
    this.director.hit(kind, kind === "coin" ? [at.x, at.y, at.z] : [at.x, Math.max(0.2, at.y), 3], colour)
  }

  draw(): void {
    const { renderer, director: d, scene, camera } = this
    const { look } = d
    const q = QUALITY[this.quality]!
    const extra = this.actors.spotlight(d)
    this.slats.forEach((s, i) => s.update(d.slats[i]!, d.time, look.alarm))
    this.lights.update(d, extra)
    this.set.update(d, extra ? [extra, ...d.cones] : d.cones)
    this.bits.update(d, this.size.height)
    scene.environmentIntensity = (0.95 * look.key + look.day * 0.3) * (1 - look.alarm * 0.5)

    // Seen from under the floor, for the reflection.
    const m = camera.matrixWorld.elements
    this.below.matrixAutoUpdate = false
    this.below.matrixWorld.set(m[0]!, -m[4]!, m[8]!, m[12]!, -m[1]!, m[5]!, -m[9]!, -m[13]!, m[2]!, -m[6]!, m[10]!, m[14]!, 0, 0, 0, 1)
    this.below.matrixWorldInverse.copy(this.below.matrixWorld).invert()
    this.below.matrixWorldAutoUpdate = false
    this.below.projectionMatrix.copy(camera.projectionMatrix)
    this.below.projectionMatrix.elements[9]! *= -1
    this.below.projectionMatrixInverse.copy(this.below.projectionMatrix).invert()
    this.set.floorUniforms.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.below.projectionMatrix).multiply(this.below.matrixWorldInverse)

    renderer.shadowMap.needsUpdate = q.shadows
    this.set.floor.visible = this.bits.dust.visible = false
    renderer.setRenderTarget(this.mirror)
    renderer.render(scene, this.below)
    this.set.floor.visible = this.bits.dust.visible = true
    this.bits.dust.visible = q.glow
    renderer.setRenderTarget(this.post.picture)
    renderer.render(scene, camera)

    const source = this.onScreen([0, 4.1, -1.6]), corner = this.onScreen([look.eye[0] < 0 ? -9.6 : 9.6, 8.8, 0.4])
    this.post.render({
      time: d.time, exposure: look.exposure, lines: look.lines, flash: d.flash, flashColour: d.flashColour, day: look.day, rays: look.rays, punch: d.punch, blindFar: camera.position.z,
      source: new Vector2(...source), blind: new Vector2(Math.abs(corner[0] - source[0]), Math.abs(corner[1] - source[1]))
    }, q.glow)
  }

  /** Where a point of the stage is on the screen, 0 to 1 from the bottom left. */
  onScreen(at: Vec3): [number, number] {
    const p = new Vector3(...at).project(this.camera)
    return [p.x * 0.5 + 0.5, p.y * 0.5 + 0.5]
  }

  /** The middle of the top of each podium, 0 to 1 from the top left. Null while there are none. */
  podiumPlaces(): [number, number][] | null {
    const { director: d } = this
    if (d.look.podium < 0.02) return null
    return PODIUMS.map(({ x, tall }, i) => {
      const [sx, sy] = this.onScreen([x, tall * d.podiums[i]!, PODIUM_Z])
      return [sx, 1 - sy]
    })
  }

  dispose(): void {
    this.lights.dispose()
    this.actors.dispose()
    this.cover.dispose()
    this.coins.dispose()
    this.slats.forEach((s) => s.dispose())
    this.bits.confetti.dispose()
    this.bits.sparks.dispose()
    this.scene.traverse((o) => {
      if (!("geometry" in o)) return
      const { geometry, material } = o as Mesh
      geometry.dispose()
      ;([] as Material[]).concat(material).forEach((x) => x.dispose())
    })
    this.post.dispose()
    this.mirror.dispose()
    this.room.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  /** Points a camera the way a look says. With a director the camera also floats a little and shakes. */
  private aim(camera: PerspectiveCamera, look: Look, d: Director | null): void {
    const t = d?.time ?? 0, jolt = d?.jolt ?? [0, 0, 0], float = d ? (this.scenery === "guess" || this.scenery === "steal" || this.scenery === "table" ? 0.5 : 1) : 0
    camera.position.set(look.eye[0] + float * Math.sin(t * 0.23) * 0.55 + jolt[0]! * 0.34, look.eye[1] + float * Math.sin(t * 0.31) * 0.22 + jolt[1]! * 0.3, look.eye[2] + float * Math.sin(t * 0.17) * 0.4)
    const roll = look.roll + jolt[2]! * 0.02
    camera.up.set(Math.sin(roll), Math.cos(roll), 0)
    camera.lookAt(look.at[0] + jolt[0]! * 0.12, look.at[1] + jolt[1]! * 0.12, look.at[2])
    // A tall or square window still shows the whole blind.
    const half = Math.tan((look.fov * Math.PI) / 360) * Math.max(1, 1.72 / this.aspect)
    camera.fov = (Math.atan(half) * 360) / Math.PI
    camera.aspect = this.aspect
    camera.updateProjectionMatrix()
    // Slides the picture without turning the camera, so there is room for the panels.
    camera.projectionMatrix.elements[8] = -look.shift[0]
    camera.projectionMatrix.elements[9] = -look.shift[1]
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
  }

  /** Makes the pictures match the size of the canvas on the page and the quality step. */
  private fit(): void {
    const { canvas, size, renderer } = this
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const wantW = Math.max(1, canvas.clientWidth * ratio), wantH = Math.max(1, canvas.clientHeight * ratio)
    const most = Math.min(1, Math.sqrt(this.mostPixels / (wantW * wantH)))
    const outW = Math.round(wantW * most), outH = Math.round(wantH * most)
    const q = QUALITY[this.quality]!
    const width = Math.max(1, Math.round(outW * q.scale)), height = Math.max(1, Math.round(outH * q.scale))
    if (size.width === width && size.height === height && size.outW === outW && size.outH === outH) return
    Object.assign(size, { width, height, outW, outH })
    this.aspect = outW / outH
    renderer.setSize(outW, outH, false)
    this.post.resize(width, height, q.samples)
    this.mirror.setSize(Math.max(1, Math.round(width * q.mirror)), Math.max(1, Math.round(height * q.mirror)))
    this.lights.setShadows(q.shadows)
  }
}


