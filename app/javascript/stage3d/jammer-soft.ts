// The parts of a 3D Jammer that bend: sleeves and the loose ends of the blindfold. They are small and redrawn every frame.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, SphereGeometry, Vector3 } from "three"

const RINGS = 11, SIDES = 9
const STEPS = 11

function grid(rows: number, columns: number, colour: string, wrap: boolean) {
  const g = new BufferGeometry(), index: number[] = [], count = rows * columns
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < (wrap ? columns : columns - 1); c++) {
    const a = r * columns + c, b = r * columns + ((c + 1) % columns)
    index.push(a, b, a + columns, b, b + columns, a + columns)
  }
  for (const name of ["position", "normal"]) g.setAttribute(name, new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage))
  const c = new Color(colour), data = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) c.toArray(data, i * 3)
  g.setAttribute("color", new BufferAttribute(data, 3))
  g.setIndex(index)
  return g
}

export const sleeveShape = (colour: string) => grid(RINGS, SIDES, colour, true)
export const ribbonShape = (colour: string) => grid(STEPS, 8, colour, true)

const at = new Vector3(), along = new Vector3(), side = new Vector3(), over = new Vector3(), out = new Vector3()

export function drawSleeve(g: BufferGeometry, from: Vector3, elbow: Vector3, to: Vector3) {
  const p = g.getAttribute("position") as BufferAttribute, n = g.getAttribute("normal") as BufferAttribute
  for (let r = 0; r < RINGS; r++) {
    const t = r / (RINGS - 1), u = 1 - t
    at.set(0, 0, 0).addScaledVector(from, u * u).addScaledVector(elbow, 2 * u * t).addScaledVector(to, t * t)
    along.set(0, 0, 0).addScaledVector(from, -u).addScaledVector(elbow, u - t).addScaledVector(to, t).normalize()
    side.set(0, 0.12, 1).cross(along).normalize(); over.crossVectors(along, side)
    const radius = 10.5 - 2.2 * t
    for (let s = 0; s < SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2
      out.set(0, 0, 0).addScaledVector(side, Math.cos(a)).addScaledVector(over, Math.sin(a))
      n.setXYZ(r * SIDES + s, out.x, out.y, out.z)
      p.setXYZ(r * SIDES + s, at.x + out.x * radius, at.y + out.y * radius, at.z + out.z * radius)
    }
  }
  p.needsUpdate = n.needsUpdate = true
  g.computeBoundingSphere()
}

/** A strip of cloth that starts at the knot and curls as it swings. It ends in two points, like a pennant. */
export function drawRibbon(g: BufferGeometry, angle: number, bend: number, swing: number, length: number, forward: number) {
  const p = g.getAttribute("position") as BufferAttribute, n = g.getAttribute("normal") as BufferAttribute
  // Eight points around a flat strip: position across (-1..1) and which face. In this order the outside is the front,
  // otherwise the cloth is drawn inside out and looks see-through.
  const ring: [number, number][] = [[-1, 0], [-0.45, -1], [0, -1], [0.45, -1], [1, 0], [0.45, 1], [0, 1], [-0.45, 1]]
  let [x, y, z] = [0, 0, 0]
  for (let r = 0; r < STEPS; r++) {
    const t = r / (STEPS - 1), a = angle + bend * t + swing * (0.35 + t), ripple = Math.sin(t * 5.2 + swing * 2 + angle) * 2.6 * t
    const dx = Math.cos(a), dy = Math.sin(a), width = 5 + 9.5 * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2)
    if (r) { x += dx * length / (STEPS - 1); y += dy * length / (STEPS - 1); z = Math.sin(t * 2) * forward * 7 }
    ring.forEach(([across, face], k) => {
      const thick = r === STEPS - 1 ? 0 : 2, notch = r === STEPS - 1 ? -(1 - Math.abs(across)) * 13 : 0, i = r * 8 + k
      p.setXYZ(i, x - dy * across * width + dx * notch, y + dx * across * width + dy * notch, z + ripple + face * thick - Math.abs(across) * 1.5)
      n.setXYZ(i, -dy * across * 0.45, dx * across * 0.45, face || 0.3)
    })
  }
  p.needsUpdate = n.needsUpdate = true
  g.computeBoundingSphere()
}

export function knotShape(colour: string) {
  const g = new SphereGeometry(1, 14, 9), p = g.getAttribute("position"), v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const fold = 1 + 0.07 * Math.cos(Math.atan2(v.y, v.x) * 5 + v.z * 2)
    p.setXYZ(i, v.x * 9.5 * fold, v.y * 11.5 * fold, v.z * 9)
  }
  g.computeVertexNormals()
  const c = new Color(colour), data = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) c.toArray(data, i * 3)
  g.setAttribute("color", new BufferAttribute(data, 3)); g.deleteAttribute("uv")
  return g
}
