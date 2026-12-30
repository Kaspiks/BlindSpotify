import { BufferAttribute, Color, Euler, Group, LatheGeometry, Mesh, MeshPhysicalMaterial, Quaternion, Vector2, Vector3, type BufferGeometry, type PerspectiveCamera } from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import { roundedBox } from "./geometry"
import { clamp } from "./math"

/** Coins hang this far from the camera: in front of everything, and above the floor wherever they are on the screen. */
const AWAY = 7
const FLY = 0.5
const LEAVE = 0.32

type Coin = { mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>; x: number; y: number; size: number; age: number; leaving: number | null; lean: number }

/** A thick token, 1 unit across, facing +z: raised rim, milled edge and the five slats of the logo on both faces. */
function token(): BufferGeometry {
  const half = 0.1, floor = 0.035
  // From the bottom up, so the faces look outwards.
  const outline = [[0.0001, -floor], [0.37, -floor], [0.4, -half], [0.47, -half], [0.5, -half + 0.03], [0.5, half - 0.03], [0.47, half], [0.4, half], [0.37, floor], [0.0001, floor]]
  const body = new LatheGeometry(outline.map(([r, y]) => new Vector2(r, y)), 56).rotateX(Math.PI / 2).toNonIndexed()
  // Hard edges between the rim and the sunk face.
  body.computeVertexNormals()
  const parts: BufferGeometry[] = [body]
  for (const face of [-1, 1])
    for (let i = 0; i < 5; i++) parts.push(roundedBox([0.36, 0.56, 0.62, 0.56, 0.36][i]!, 0.082, 0.09, 0.025).rotateZ(0.12).translate(0, (2 - i) * 0.122, face * 0.045).toNonIndexed())
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    parts.push(roundedBox(0.035, 0.045, 0.13, 0.01, { bend: 1 }).rotateZ(a).translate(Math.cos(a) * 0.497, Math.sin(a) * 0.497, 0).toNonIndexed())
  }
  // The sunk face is darker, so the slats and the rim stand out from across the room.
  parts.forEach((part, n) => {
    const at = part.getAttribute("position"), shade = new Float32Array(at.count * 3)
    for (let i = 0; i < at.count; i++) shade.fill(n === 0 && Math.hypot(at.getX(i), at.getY(i)) < 0.38 ? 0.3 : 1, i * 3, i * 3 + 3)
    part.setAttribute("color", new BufferAttribute(shade, 3))
  })
  const whole = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return whole
}

/** Tokens the players put down. Each stays at its place on the screen until they are cleared. */
export class Coins {
  readonly group = new Group()
  private geometry: BufferGeometry | null = null
  private coins: Coin[] = []

  add(x: number, y: number, size: number, colour: string, still: boolean): void {
    this.geometry ??= token()
    const paint = new Color(colour)
    const mesh = new Mesh(this.geometry, new MeshPhysicalMaterial({ color: paint, emissive: paint, vertexColors: true, emissiveIntensity: 0.4, metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }))
    mesh.castShadow = true
    this.group.add(mesh)
    this.coins.push({ mesh, x, y, size, age: still ? 9 : 0, leaving: null, lean: ((this.coins.length * 37) % 11) / 11 - 0.5 })
  }

  clear(still: boolean): void {
    if (still) for (const c of [...this.coins]) this.remove(c)
    this.coins.forEach((c, i) => (c.leaving ??= -i * 0.05))
  }

  /** Coins go with the camera, so each stays exactly on its place on the page while the camera floats or changes scene. */
  update(dt: number, camera: PerspectiveCamera): void {
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1), back = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2)
    const screen = (2 * AWAY) / camera.projectionMatrix.elements[5]!
    const spin = new Quaternion(), turn = new Euler()
    for (const c of [...this.coins]) {
      c.age += dt
      const ray = new Vector3(c.x * 2 - 1, 1 - c.y * 2, 0.5).unproject(camera).sub(camera.position)
      const goal = camera.position.clone().addScaledVector(ray, -AWAY / ray.dot(back))
      const tall = c.size * screen
      // Tossed up from below, three turns, then it slaps down and rocks.
      const k = clamp(c.age / FLY), land = Math.max(0, c.age - FLY)
      const rock = land > 0 ? Math.exp(-land * 6) * Math.cos(land * 26) : 0
      const arc = Math.sin(k * Math.PI) * 2.2 * tall - (1 - k) * 3 * tall
      const out = c.leaving === null ? 0 : clamp(c.leaving / LEAVE)
      c.mesh.position.copy(goal).addScaledVector(up, arc + out * out * 3 * tall).addScaledVector(back, Math.sin(k * Math.PI) * 0.9)
      turn.set(-0.22 + (1 - k) * Math.PI * 6 + rock * 0.3 + out * 9, c.lean * 0.5 + rock * 0.25, c.lean * 0.35)
      c.mesh.quaternion.copy(camera.quaternion).multiply(spin.setFromEuler(turn))
      c.mesh.scale.setScalar(tall * (1 + rock * 0.12) * (1 - out * 0.96))
      if (c.leaving === null) continue
      // Below zero it is still waiting for its turn.
      c.leaving += dt
      if (out >= 1) this.remove(c)
    }
  }

  dispose(): void {
    for (const c of [...this.coins]) this.remove(c)
    this.geometry?.dispose()
  }

  private remove(c: Coin): void {
    this.group.remove(c.mesh)
    c.mesh.material.dispose()
    this.coins = this.coins.filter((x) => x !== c)
  }
}
