// The shapes of the 3D Jammers, made from the same outlines and measurements as the flat drawings.
// Units are those of the drawing (1 unit = 1/180 of a Jammer), y points up and the ground is y = 0.
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, ExtrudeGeometry, IcosahedronGeometry,
  Object3D, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3
} from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import type { JammerBody, JammerColour, JammerTraits } from "../controllers/fx/jammer.js"

type Point = [number, number]
export type Face = (x: number, y: number) => number

const TAU = Math.PI * 2
const INK = "#0e2226"
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Height above the ground of a y in the drawing. */
export const heightOf = (body: JammerBody) => { const base = body.f ? 228.5 : 213.5; return (y: number) => base - y }

// ---------- Bodies ----------

// How deep each body is compared with its width, and how square it is seen from above (2 = round).
const DEPTH = [0.95, 0.84, 0.74, 0.9, 0.96, 0.96, 0.9, 0.86, 0.74, 0.66, 0.86, 0.5]
const SQUARE = [2.1, 2, 4.2, 2, 2, 2, 2, 2.3, 2.7, 3, 2, 2]

/** Points along an outline from the drawing (only M, L, H, V, C, S, Q and Z, all absolute). */
function outline(d: string): Point[] {
  const points: Point[] = []
  let [x, y, hx, hy] = [0, 0, 0, 0]
  for (const [, command, rest] of d.matchAll(/([MLHVCSQZ])([^MLHVCSQZ]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4 }[command] ?? 0
    for (let i = 0; size && i < n.length; i += size) {
      const a = n.slice(i, i + size)
      if (size < 3) {
        if (command === "H") x = a[0]
        else if (command === "V") y = a[0]
        else [x, y] = a
        points.push([x, y]); hx = x; hy = y
        continue
      }
      if (command === "S") a.unshift(2 * x - hx, 2 * y - hy)
      if (command === "Q") a.splice(0, 2, x + (a[0] - x) * 2 / 3, y + (a[1] - y) * 2 / 3, a[2] + (a[0] - a[2]) * 2 / 3, a[3] + (a[1] - a[3]) * 2 / 3)
      for (let s = 1; s <= 14; s++) {
        const t = s / 14, u = 1 - t, at = (o: number, from: number) => u * u * u * from + 3 * u * u * t * a[o] + 3 * u * t * t * a[o + 2] + t * t * t * a[o + 4]
        points.push([at(0, x), at(1, y)])
      }
      ;[hx, hy, x, y] = [a[2], a[3], a[4], a[5]]
    }
  }
  return points
}

/** Left and right edge of an outline at one height. */
function span(points: Point[], y: number): Point {
  let [left, right] = [Infinity, -Infinity]
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]
    if ((ay - y) * (by - y) > 0 || ay === by) return
    const x = lerp(ax, bx, (y - ay) / (by - ay))
    left = Math.min(left, x); right = Math.max(right, x)
  })
  return left > right ? [100, 100] : [left, right]
}

type Row = { x: number; y: number; w: number; d: number }

/** A closed skin over horizontal slices. `hem` can move a point of a slice up or down. */
function loft(rows: Row[], square: number, around: number, hem?: (row: number, angle: number) => number) {
  const position: number[] = [], index: number[] = []
  const first = rows[0], last = rows[rows.length - 1]
  position.push(first.x, first.y, 0)
  rows.forEach((row, r) => {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / square
      position.push(row.x + Math.sign(c) * Math.abs(c) ** e * row.w, row.y + (hem?.(r, a) ?? 0), Math.sign(s) * Math.abs(s) ** e * row.d)
    }
  })
  position.push(last.x, last.y, 0)
  const at = (r: number, i: number) => 1 + r * around + (i % around)
  for (let i = 0; i < around; i++) {
    index.push(0, at(0, i + 1), at(0, i), position.length / 3 - 1, at(rows.length - 1, i), at(rows.length - 1, i + 1))
    for (let r = 0; r < rows.length - 1; r++) index.push(at(r, i), at(r, i + 1), at(r + 1, i), at(r, i + 1), at(r + 1, i + 1), at(r + 1, i))
  }
  return skin(position, index)
}

function skin(position: number[], index: number[]) {
  const g = new BufferGeometry()
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A pillow with the outline as its edge. */
function pillow(points: Point[], centre: Point, up: (y: number) => number, depth: number, square: number, squareSide: number) {
  const around = 70, rings = 12, position: number[] = [], index: number[] = []
  const sharp = Array.from({ length: around }, (_, i) => {
    const a = (i / around) * TAU, dx = Math.cos(a), dy = -Math.sin(a)
    let far = 0
    points.forEach(([ax, ay], k) => {
      const [bx, by] = points[(k + 1) % points.length], ex = bx - ax, ey = by - ay, det = ex * dy - ey * dx
      if (Math.abs(det) < 1e-9) return
      const px = ax - centre[0], py = ay - centre[1], t = (ex * py - ey * px) / det, s = (dx * py - dy * px) / det
      if (s >= 0 && s <= 1) far = Math.max(far, t)
    })
    return far
  })
  // Round off the tips, as a mould would
  const radius = sharp.map((r, i) => (sharp[(i + around - 2) % around] + 2 * sharp[(i + around - 1) % around] + 3 * r + 2 * sharp[(i + 1) % around] + sharp[(i + 2) % around]) / 9)
  position.push(centre[0] - 100, up(centre[1]), depth)
  for (let r = 1; r < rings; r++) {
    const t = (r / rings) * Math.PI, out = Math.sin(t) ** (2 / squareSide), z = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** (2 / square) * depth
    for (let i = 0; i < around; i++) {
      const a = (i / around) * TAU
      position.push(centre[0] - 100 + Math.cos(a) * radius[i] * out, up(centre[1]) + Math.sin(a) * radius[i] * out, z)
    }
  }
  position.push(centre[0] - 100, up(centre[1]), -depth)
  const at = (r: number, i: number) => 1 + r * around + (i % around), end = position.length / 3 - 1
  for (let i = 0; i < around; i++) {
    index.push(0, at(0, i), at(0, i + 1), end, at(rings - 2, i + 1), at(rings - 2, i))
    for (let r = 0; r < rings - 2; r++) index.push(at(r, i), at(r + 1, i), at(r, i + 1), at(r, i + 1), at(r + 1, i), at(r + 1, i + 1))
  }
  return skin(position, index)
}

/** A ball, and soft spikes that leave room for the blindfold and the face. Those on its head (`crest`) sink in when the blindfold is pushed up. */
function spiky(body: JammerBody, up: (y: number) => number) {
  const middle = up(128), wide = 73, high = 69, deep = 66, rows = 16
  const ball = loft(Array.from({ length: rows }, (_, i) => { const a = ((i + 0.6) / (rows + 0.2)) * Math.PI; return { x: 0, y: middle + Math.cos(a) * high, w: Math.sin(a) * wide, d: Math.sin(a) * deep } }), 2, 30)
  const count = 84, low = { position: [] as number[], index: [] as number[], normal: [] as number[] }, crest: typeof low = { position: [], index: [], normal: [] }
  const out = new Vector3(), one = new Vector3(), two = new Vector3(), v = new Vector3(), eyes = up(body.face)
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * i + 1) / count, a = i * 2.39996 + 0.4, flat = Math.sqrt(1 - y * y)
    out.set(Math.cos(a) * flat, y, Math.sin(a) * flat)
    const at = middle + y * high
    if (Math.abs(at - eyes) < 21 || y < -0.86 || (out.z > 0 && Math.hypot(out.x * wide * 0.8, at - up(body.m)) < 34)) continue
    one.set(0, 1, 0).addScaledVector(out, -out.y).normalize(); two.crossVectors(out, one)
    const { position, index, normal } = at > eyes ? crest : low
    const from = position.length / 3, tall = 21 + 5 * Math.sin(i * 1.7)
    for (let r = 0; r < 4; r++) for (let s = 0; s < 7; s++) {
      const t = [0, 0.45, 0.92, 1][r], w = [13.5, 6.8, 2.2, 0.01][r], b = (s / 7) * TAU
      v.copy(out).multiplyScalar(t * tall - 4).addScaledVector(one, Math.cos(b) * w).addScaledVector(two, Math.sin(b) * w)
      position.push(out.x * wide + v.x, at + v.y, out.z * deep + v.z)
      v.copy(out).multiplyScalar([1.4, 0.6, 1, 9][r]).addScaledVector(one, Math.cos(b)).addScaledVector(two, Math.sin(b)).normalize()
      normal.push(v.x, v.y, v.z)
      if (r < 3) { const p = from + r * 7 + s, q = from + r * 7 + (s + 1) % 7; index.push(p, q, p + 7, q, q + 7, p + 7) }
    }
  }
  const [spikes, tuft] = [low, crest].map(({ position, index, normal }) => skin(position, index).setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3)))
  return { body: mergeGeometries([ball, spikes])!, smooth: ball, crest: tuft }
}

/** The body, and the hat of the mushroom as a second skin. */
export function bodyShape({ body, kind }: JammerTraits): { body: BufferGeometry; cap?: BufferGeometry; smooth?: BufferGeometry; crest?: BufferGeometry } {
  const points = outline(body.d), up = heightOf(body), depth = DEPTH[kind], square = SQUARE[kind]
  if (kind === 6) return spiky(body, up)
  if (kind === 9) return { body: pillow(points, [100, 122], up, 58, 2.6, 2.5) }
  if (kind === 11) return { body: pillow(points, [100, 128], up, 50, 2, 1.75) }

  const [top, bottom] = points.reduce(([a, b], p) => [Math.min(a, p[1]), Math.max(b, p[1])], [Infinity, -Infinity])
  const slice = (y: number, round = 1): Row => { const [l, r] = span(points, y); return { x: (l + r) / 2 - 100, y: up(y), w: (r - l) / 2 * round, d: (r - l) / 2 * round * depth } }
  // More slices near the ends, where the outline turns quickly.
  const slices = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => slice(lerp(from, to, (1 - Math.cos(((i + 0.35) / (count - 0.3)) * Math.PI)) / 2)))

  if (kind === 5) {
    const under = [0.985, 0.93, 0.8, 0.5].map((w, i) => ({ x: 0, y: up([116, 119, 120, 118][i]), w: 88 * w, d: 88 * w * depth }))
    return { body: loft([{ ...slice(124), y: up(112) }, ...slices(122, bottom, 11)], 2.3, 34), cap: loft([...slices(top, 111, 11), ...under], 2, 40) }
  }
  if (kind === 7) {
    const rows = slices(top, 300, 18).filter((r) => r.y > up(186)).map((r) => ({ ...r, w: Math.max(r.w, 1) }))
    const skirt = [190, 199, 203, 199, 186, 160].map((y, i) => { const w = [64, 65, 62, 58, 54, 40][i]; return { x: 0, y: up(y), w, d: w * depth } })
    const wave = [0.15, 0.8, 1, 0.9, 0.5, 0]
    return { body: loft([...rows, ...skirt], square, 70, (r, a) => r < rows.length ? 0 : -8.5 * wave[r - rows.length] * Math.cos(7 * (a - Math.PI / 2))) }
  }
  return { body: loft(slices(top, bottom, 21), square, 36) }
}

/** How far forward the front of a body is at a place. */
export function frontOf(...shapes: (BufferGeometry | undefined)[]): Face {
  const parts = shapes.filter((s) => s !== undefined).map((s) => ({ p: s.getAttribute("position").array, i: s.getIndex()!.array }))
  return (x, y) => {
    let z = -Infinity
    for (const { p, i } of parts) for (let t = 0; t < i.length; t += 3) {
      const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3
      if (p[a + 2] + p[b + 2] + p[c + 2] <= 0) continue
      const abx = p[b] - p[a], aby = p[b + 1] - p[a + 1], acx = p[c] - p[a], acy = p[c + 1] - p[a + 1], det = abx * acy - acx * aby
      if (Math.abs(det) < 1e-9) continue
      const px = x - p[a], py = y - p[a + 1], u = (px * acy - acx * py) / det, v = (abx * py - px * aby) / det
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) z = Math.max(z, p[a + 2] + u * (p[b + 2] - p[a + 2]) + v * (p[c + 2] - p[a + 2]))
    }
    return z === -Infinity ? 0 : z
  }
}

// ---------- The blindfold ----------

const AROUND = 48
const HEM: [number, number][] = [[-15, -4], [-17, 1.5], [-15.5, 4.5], [-10, 6], [-5, 6.5], [0, 6.6], [5, 6.5], [10, 6], [15.5, 4.5], [17, 1.5], [15, -4]]
/** Where on the blindfold the knot is: the angle from the right hand side to the front. */
export const KNOT = 0.3

export type Band = { position: Float32Array; normal: Float32Array; reach: (angle: number) => number; y: number; length: number }

/** The blindfold pulled tight around a body at one height. It does not follow hollows, like real cloth. */
export function band(shapes: BufferGeometry[], y: number): Band {
  const tilt = 0.08
  const hulls = [-14, -5, 5, 14].map((o) => hull(shapes, y + o, tilt))
  const reachAt = (offset: number, i: number) => {
    const f = Math.min(2.999, Math.max(0, offset < -5 ? (offset + 14) / 9 : offset < 5 ? 1 + (offset + 5) / 10 : 2 + (offset - 5) / 9)), k = Math.floor(f)
    return lerp(hulls[k][i % AROUND], hulls[k + 1][i % AROUND], f - k)
  }
  const g = new BufferGeometry(), position: number[] = [], uv: number[] = [], index: number[] = []
  for (let i = 0; i <= AROUND; i++) {
    const a = (i / AROUND) * TAU
    HEM.forEach(([o, out]) => {
      // Creases that run into the knot
      const near = Math.min(Math.abs(a - KNOT), TAU - Math.abs(a - KNOT)), crease = Math.exp(-near * 2.4)
      const r = reachAt(o, i) + out + (Math.abs(o) < 15 ? 1.7 * crease * Math.sin(o * (0.5 - near * 0.12) + near * 2) : 0)
      position.push(Math.cos(a) * r, y + o - Math.sin(a) * r * tilt, Math.sin(a) * r)
      uv.push(i / AROUND, o)
    })
  }
  for (let i = 0; i < AROUND; i++) for (let k = 0; k < HEM.length - 1; k++) {
    const a = i * HEM.length + k, b = a + HEM.length
    index.push(a, a + 1, b, a + 1, b + 1, b)
  }
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3)); g.setIndex(index); g.computeVertexNormals()
  const normal = g.getAttribute("normal").array as Float32Array
  for (let k = 0; k < HEM.length * 3; k++) normal[k] = normal[normal.length - HEM.length * 3 + k] = normal[k] + normal[normal.length - HEM.length * 3 + k]
  const middle = Array.from({ length: AROUND }, (_, i) => reachAt(0, i))
  return {
    position: g.getAttribute("position").array as Float32Array, normal, y, length: middle.reduce((sum, r) => sum + r * TAU / AROUND, 0),
    reach: (angle) => { const f = ((angle / TAU + 1) % 1) * AROUND, k = Math.floor(f); return lerp(middle[k % AROUND], middle[(k + 1) % AROUND], f - k) + 6.6 }
  }
}

export function bandGeometry(shape: Band) {
  const g = new BufferGeometry(), uv: number[] = [], index: number[] = []
  for (let i = 0; i <= AROUND; i++) HEM.forEach(([o]) => uv.push(i / AROUND, o))
  for (let i = 0; i < AROUND; i++) for (let k = 0; k < HEM.length - 1; k++) { const a = i * HEM.length + k, b = a + HEM.length; index.push(a, a + 1, b, a + 1, b + 1, b) }
  g.setAttribute("position", new BufferAttribute(shape.position.slice(), 3))
  g.setAttribute("normal", new BufferAttribute(shape.normal.slice(), 3))
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  return g
}

function hull(shapes: BufferGeometry[], y: number, tilt: number): number[] {
  const cut: Point[] = []
  for (const s of shapes) {
    const p = s.getAttribute("position").array, i = s.getIndex()!.array, off = (v: number) => p[v * 3 + 1] + p[v * 3 + 2] * tilt - y
    for (let t = 0; t < i.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = i[t + e], b = i[t + (e + 1) % 3], oa = off(a), ob = off(b)
      if (a < b && oa * ob < 0) { const f = oa / (oa - ob); cut.push([lerp(p[a * 3], p[b * 3], f), lerp(p[a * 3 + 2], p[b * 3 + 2], f)]) }
    }
  }
  cut.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Point[]) => {
    const h: Point[] = []
    for (const q of list) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (q[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (q[0] - h[h.length - 2][0]) <= 0) h.pop()
      h.push(q)
    }
    return h.slice(0, -1)
  }
  const ring = [...half(cut), ...half([...cut].reverse())]
  const raw = Array.from({ length: AROUND }, (_, i) => {
    const c = Math.cos((i / AROUND) * TAU), s = Math.sin((i / AROUND) * TAU)
    let far = 20
    ring.forEach(([ax, az], k) => {
      const [bx, bz] = ring[(k + 1) % ring.length], ex = bx - ax, ez = bz - az, det = ex * s - ez * c
      if (Math.abs(det) < 1e-9) return
      const t = (ex * az - ez * ax) / det, f = (c * az - s * ax) / det
      if (f >= 0 && f <= 1) far = Math.max(far, t)
    })
    return far
  })
  return raw.map((r, i) => Math.max(r, (raw[(i + AROUND - 1) % AROUND] + r + raw[(i + 1) % AROUND]) / 3))
}

// ---------- Small parts ----------

const helper = new Object3D()
type Place = { at?: [number, number, number]; turn?: [number, number, number]; size?: [number, number, number] | number }

/** Moves a part to its place and paints it. All parts of one mesh then become one geometry. */
function part(g: BufferGeometry, colour: string, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: Place = {}) {
  helper.position.set(...at); helper.rotation.set(...turn)
  typeof size === "number" ? helper.scale.setScalar(size) : helper.scale.set(...size)
  helper.updateMatrix()
  return paint(g.applyMatrix4(helper.matrix), colour)
}

function paint(g: BufferGeometry, colour: string) {
  const c = new Color(colour), n = g.getAttribute("position").count, data = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(data, i * 3)
  g.setAttribute("color", new BufferAttribute(data, 3))
  g.deleteAttribute("uv")
  if (!g.getIndex()) g.setIndex(Array.from({ length: n }, (_, i) => i))
  return g
}

function join(parts: BufferGeometry[]) {
  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  return g
}

const ball = (w = 14, h = 10) => new SphereGeometry(1, w, h)
const curve = (points: [number, number, number][]) => new CatmullRomCurve3(points.map((p) => new Vector3(...p)))

/** A tube whose thickness changes along the way, closed at both ends. */
function horn(points: [number, number, number][], radius: (t: number) => number, along = 14, around = 12) {
  const line = curve(points), g = new TubeGeometry(line, along, 1, around), p = g.getAttribute("position"), v = new Vector3(), c = new Vector3()
  for (let i = 0; i <= along; i++) for (let j = 0; j <= around; j++) {
    const k = i * (around + 1) + j
    line.getPointAt(i / along, c); v.fromBufferAttribute(p, k).sub(c).multiplyScalar(radius(i / along)).add(c)
    p.setXYZ(k, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

function puffy(points: Point[], depth: number, bevel: number) {
  const shape = new Shape(); points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, bevelOffset: -bevel * 0.4, curveSegments: 10 })
  return g.translate(0, 0, -depth / 2)
}

/** Ears, horns and fins (`side`, one on each side) or what grows on top (`mid`), which makes room for a crown. */
export function topShape(top: number, body: JammerBody, { c, k, b, bd, p }: JammerColour): { side?: BufferGeometry; mid?: BufferGeometry } {
  const dome = (r: number) => Math.sqrt(Math.max(0, 1 - r * r))
  const make: (() => BufferGeometry[])[] = [
    () => [part(horn([[-4, -18, 0], [4, 2, 1], [15, 20, 1], [25, 41, 3]], (t) => 16.5 * (1 - t) ** 0.72 + 0.8, 12, 12), "#fff3dc")],
    () => [part(ball(), c, { at: [2, 22, 0], turn: [0, 0, -0.1], size: [15.5, 38, 9.5] }), part(ball(), p, { at: [2.4, 24, 4.6], turn: [0, 0, -0.1], size: [9, 28, 6.6] })],
    () => [part(horn([[-1, -14, 0], [4, 2, 0], [10, 18, 0], [15, 34, 0]], (t) => 21 * (1 - t) ** 0.8 + 1.8, 16, 18), c, { size: [1, 1, 0.62] }), part(horn([[1, -8, 0], [5, 2, 0], [9, 12, 0], [12, 23, 0]], (t) => 13 * (1 - t) ** 0.8 + 0.8, 12, 16), k, { at: [0, 0, 7], size: [1, 1, 0.5] })],
    () => [part(ball(), c, { at: [6, 2, 0], size: [23, 23, 13] }), part(ball(), k, { at: [7, 3, 6.5], size: [13, 13, 8.5] })],
    () => [part(horn([[0, -12, 0], [0, 4, 0], [4, 17, 0], [11, 27, 0]], () => 4, 14, 10), "#183238"), part(ball(24, 18), b, { at: [13, 35, 0], size: 14.5 })],
    () => [[-22, 17, 0.32, 13], [0, 36, -0.02, 15.5], [22, 21, -0.36, 13]].map(([x, h, lean, r], i) => part(horn([[0, -20, 0], [0, h * 0.3, 0], [0, h, 0]], (t) => r * (1 - t) ** 0.75 + 1, 12, 14), i === 2 ? bd : b, { at: [x, 0, 0], turn: [0, 0, lean], size: [1, 1, 0.75] })),
    () => [[-12, 6, 15], [1, 16, 17], [15, 8, 15], [2, 2, 18]].map(([x, y, r]) => part(ball(12, 8), k, { at: [x, y, 0], size: [r * 0.94, r, r * 0.86] })),
    () => [
      part(horn([[0, -14, 0], [0, 14, 0], [2, 46, 0]], (t) => 16.5 * (1 - t) ** 0.95 + 1, 20, 18), "#ffd23d"),
      part(new TubeGeometry(curve(Array.from({ length: 34 }, (_, i) => { const t = 0.1 + i / 41, a = i * 0.62, r = 16.5 * (1 - t) ** 0.95 + 0.6; return [Math.cos(a) * r + t, -14 + 60 * t, Math.sin(a) * r] as [number, number, number] })), 48, 1.9, 5), "#c98508")
    ],
    () => [
      part(horn([[0, -12, 0], [0, 2, 0], [-1, 20, 0]], () => 3.6, 10, 8), "#4d8f1c"),
      ...([[-1, "#9ddc36", 0.3], [1, "#5fb81e", -0.42]] as const).map(([way, colour, lean]) => part(leaf(), colour, { at: [way, 19, 0], turn: [0.25, way < 0 ? Math.PI : 0, way < 0 ? -lean : -lean], size: 1 }))
    ],
    () => [part(puffy([[-12, -8], [30, 16], [26, 1], [42, -2], [25, -13], [34, -26], [-2, -24]], 4, 4), b)]
  ]
  const g = join(make[top]()), up = heightOf(body)
  if (top >= 4 && top <= 8) return { mid: g.translate(0, up(body.t), 0) }
  // Ears on a wide body turn a little to the front, so they are seen well from the TV sofa.
  const edge = dome(Math.min(0.9, body.s / 110))
  g.rotateY(-0.12).translate(body.s, up(body.sy), -4 * edge)
  const other = g.clone().scale(-1, 1, 1), i = other.getIndex()!
  for (let t = 0; t < i.count; t += 3) { const a = i.getX(t); i.setX(t, i.getX(t + 1)); i.setX(t + 1, a) }
  return { side: join([g, other]) }
}

function leaf() {
  const g = new SphereGeometry(1, 18, 12), q = g.getAttribute("position")
  for (let i = 0; i < q.count; i++) {
    const t = (q.getX(i) + 1) / 2, wide = Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.06) ** 0.8)
    q.setXYZ(i, t * 40, q.getY(i) * 2.6 + Math.sin(t * 2.4) * 13, q.getZ(i) * 0 + Math.sign(q.getZ(i)) * wide * 12.5 * Math.min(1, Math.abs(q.getZ(i)) * 1.6))
  }
  g.rotateX(1.0)
  g.computeVertexNormals()
  return g
}

export function shoeShape({ b, bd }: JammerColour) {
  const sole = new Shape()
  sole.absellipse(0, 9, 19, 20, 0, Math.PI, false).absellipse(0, -8, 16, 15, Math.PI, TAU, false)
  const base = new ExtrudeGeometry(sole, { depth: 5, bevelEnabled: true, bevelSize: 2.6, bevelThickness: 2.6, bevelSegments: 2, curveSegments: 5 }).rotateX(Math.PI / 2).translate(0, 7.6, 0)
  return join([
    part(base, "#fff6e4"),
    part(new SphereGeometry(1, 20, 7, 0, TAU, 0, Math.PI / 2), b, { at: [0, 9, 3], size: [18.4, 22, 25.5] }),
    part(new SphereGeometry(1, 20, 8, 0, TAU, 0, Math.PI / 2), bd, { at: [0, 9, 13], size: [16.8, 12.5, 17.4] }),
    part(new SphereGeometry(1, 10, 6), b, { at: [0, 26, -4], size: [14.5, 17, 14.5] })
  ])
}

export function handShape({ c }: JammerColour) {
  return join([part(ball(13, 9), c, { size: [15, 15.5, 14] }), part(ball(8, 6), c, { at: [-10.5, 7, 6], turn: [0, 0, 0.7], size: [5.6, 8.5, 5.6] })])
}

export function crownShape() {
  const around = 48, position: number[] = [], index: number[] = []
  const rows: [number, number][] = [[0, 0], [2.4, -1], [3.6, 2], [3.4, 9], [3.2, 14], [3, 1], [0.4, 1], [0, 0]]
  for (let i = 0; i < around; i++) {
    const a = (i / around) * TAU, wave = Math.abs(((i / around) * 6) % 1 - 0.5) * 2, peak = 17 + 27 * wave ** 1.35
    rows.forEach(([out, y], r) => { const h = r < 5 ? y : r === 7 ? 0 : peak - (r === 5 ? 1 : 0), w = 31 + out + h * 0.17; position.push(Math.cos(a) * w, h, Math.sin(a) * w) })
  }
  const n = rows.length
  for (let i = 0; i < around; i++) for (let r = 0; r < n - 1; r++) { const a = i * n + r, b = ((i + 1) % around) * n + r; index.push(a, a + 1, b, a + 1, b + 1, b) }
  const six = Array.from({ length: 6 }, (_, i) => (i / 6) * TAU)
  return {
    gold: join([paint(skin(position, index), "#ffcf45"), ...six.map((a) => part(ball(9, 7), "#ffd964", { at: [Math.cos(a) * 41.5, 46, Math.sin(a) * 41.5], size: 5.6 })), part(new TorusGeometry(34.6, 2.6, 6, 36), "#ffd964", { at: [0, 3, 0], turn: [Math.PI / 2, 0, 0] })]),
    gems: join(six.map((a, i) => part(new IcosahedronGeometry(1, 1), i % 2 ? "#f0463c" : "#4aaeff", { at: [Math.cos(a + 0.5236) * 36.6, 12, Math.sin(a + 0.5236) * 36.6], turn: [0, -a - 0.5236, 0], size: [3, 5.4, 5.4] })))
  }
}

export function tearShape() {
  const g = new SphereGeometry(1, 16, 14), p = g.getAttribute("position")
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), thin = y > 0 ? (1 - y) ** 0.55 * (1 + y * 0.4) : 1; p.setXYZ(i, y > 0 ? p.getX(i) / Math.max(0.05, Math.sqrt(1 - y * y)) * Math.min(1, thin) * Math.sqrt(1 - y * y * 0.4) * 9 : p.getX(i) * 9, y > 0 ? y * 17 : y * 9.5, p.getZ(i) * 7) }
  g.computeVertexNormals()
  return paint(g, "#6fc3ff")
}

// ---------- Faces ----------

/** Eyes for the open and the sly look, around their own middle so that they can blink. */
export function eyesShape(set: number, look: "open" | "sly", { k }: JammerColour, front: Face, middle: number) {
  const parts: BufferGeometry[] = []
  const lean = (x: number) => Math.max(-0.7, Math.min(0.7, Math.atan2(front(x - 3, middle) - front(x + 3, middle), 6)))
  const eye = (x: number, rx: number, ry: number, pupil: number, lid = false) => {
    const turn: [number, number, number] = [0, lean(x) * 0.75, 0], z = front(x, middle), s = Math.sin(turn[1]), c = Math.cos(turn[1])
    const at = (dx: number, dy: number, dz: number): [number, number, number] => [x + dx * c + dz * s, dy, z - dx * s + dz * c]
    parts.push(
      part(ball(36, 8), INK, { at: at(0, 0, -2.5), turn, size: [rx + 3.2, ry + 3.2, 9] }),
      part(ball(32, 12), "#ffffff", { at: at(0, 0, 0), turn, size: [rx, ry, 10.5] }),
      part(ball(20, 14), INK, { at: at(1.5 - Math.sign(x) * 1.5, -1.5, 6.6), turn, size: [pupil, pupil, 5.4] }),
      part(ball(10, 8), "#ffffff", { at: at(-pupil * 0.32, pupil * 0.36 - 1, 10.8), turn, size: [pupil * 0.36, pupil * 0.36, 2] }),
      part(ball(8, 6), "#ffffff", { at: at(pupil * 0.36, -pupil * 0.42 - 1, 10.9), turn, size: [pupil * 0.17, pupil * 0.17, 1.4] })
    )
    if (lid) parts.push(part(new SphereGeometry(1, 24, 10, 0, TAU, 0, Math.PI / 2), k, { at: at(0, 1.5, 0), turn: [0.12, turn[1], 0], size: [rx + 2.6, ry + 1.6, 13.4] }))
  }
  const slit = (x: number, w: number, way: number, whole = false) => {
    const line = (grow: number): Point[] => {
      const list: Point[] = []
      const top = (t: number) => whole ? lerp(12, 12, t) - Math.sin(t * Math.PI) * 9 : lerp(11, -2, t)
      for (let i = 0; i <= 7; i++) list.push([lerp(-w - grow, w + grow, i / 7) * way, top(i / 7) + grow])
      for (let i = 1; i < 7; i++) list.push([lerp(w + grow, -w - grow, i / 7) * way, top(1 - i / 7) - Math.sin((i / 7) * Math.PI) ** 0.7 * (whole ? 19 : 17) - grow * 0.8])
      return way < 0 ? list.reverse() : list
    }
    const turn: [number, number, number] = [0, lean(x) * 0.95, 0], z = front(x, middle)
    parts.push(
      part(puffy(line(3.4), 2, 1.6), INK, { at: [x, 0, z + 0.4], turn }),
      part(puffy(line(0), 2, 2), "#ffffff", { at: [x, 0, z + 2], turn }),
      part(ball(16, 12), INK, { at: [x + 4, whole ? -5 : -5.5, z + 4.6], turn, size: [whole ? 9 : 6.8, whole ? 9 : 6.8, 3.4] }),
      part(ball(8, 6), "#ffffff", { at: [x + 2, whole ? -2 : -3, z + 7.8], turn, size: [2, 2, 1] })
    )
  }
  if (look === "open") [
    () => { eye(-23, 17, 20, 10.5); eye(23, 17, 20, 10.5) }, () => eye(0, 28, 28, 16), () => { eye(-21, 21, 24, 12); eye(26, 14, 15, 8.5) },
    () => { eye(-32, 12, 14, 7.5); eye(32, 12, 14, 7.5); eye(0, 15, 17, 9.5) }, () => { eye(-23, 17, 20, 10.5, true); eye(23, 17, 20, 10.5, true) }
  ][set]()
  else [
    () => { slit(-27, 18, 1); slit(27, 18, -1) }, () => slit(0, 33, 1, true), () => { slit(-27, 20, 1); slit(26, 15, -1) },
    () => { slit(-33, 13, 1); slit(33, 13, -1); slit(0, 10, 1, true) }, () => { slit(-27, 18, 1); slit(27, 18, -1) }
  ][set]()
  return join(parts)
}

export type MouthKind = "smile" | "hmm" | "laugh" | "roar" | "sad" | "sly"

export function mouthShape(kind: MouthKind, smile: number, front: Face, middle: number) {
  const parts: BufferGeometry[] = []
  const on = (x: number, y: number, out: number): [number, number, number] => [x, middle - y, front(x, middle - y) + out]
  const line = (points: Point[], r = 3.1) => {
    const path = curve(points.map(([x, y]) => on(x, y, 0.9)))
    parts.push(part(new TubeGeometry(path, 16, r, 6), INK), ...[points[0], points[points.length - 1]].map(([x, y]) => part(ball(7, 5), INK, { at: on(x, y, 0.9), size: r })))
  }
  // Q curves of the drawing, as points
  const bow = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, n = 6): Point[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1] })
  const patch = (top: (t: number) => Point, bottom: (t: number) => Point, colour: string, out: number, nu = 14, nv = 5) => {
    const position: number[] = [], index: number[] = []
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const a = top(i / nu), b = bottom(i / nu); position.push(...on(lerp(a[0], b[0], j / nv), lerp(a[1], b[1], j / nv), out)) }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; index.push(a, a + 1, b, a + 1, b + 1, b) }
    parts.push(paint(skin(position, index), colour))
  }
  const fang = (x: number, y: number, size: number) => parts.push(part(new ConeGeometry(1, 1, 12), "#ffffff", { at: on(x, y, 1.6), turn: [Math.PI, 0, 0], size: [size * 0.42, size, size * 0.34] }))
  const laugh = (w: number, h: number) => {
    const top = (t: number): Point => { const u = 1 - t; return [lerp(-w, w, t), u * u * -6 + 2 * u * t * 2 + t * t * -6] }
    const bottom = (t: number): Point => { const a = Math.PI * (1 - t); return [Math.cos(a) * w, -6 + Math.sin(a) ** 0.8 * (h + 6)] }
    patch(top, bottom, "#5e0f22", 0.7)
    const inside = (t: number): Point => { const [x, y] = top(0.09 + t * 0.82); return [x, y + 1] }
    patch(inside, (t) => { const [x, y] = inside(t); return [x * 0.97, y + 8.5 * Math.sin(Math.PI * (0.12 + t * 0.76)) ** 0.5] }, "#ffffff", 2.2, 14, 3)
    parts.push(part(ball(16, 10), "#ff7d92", { at: on(0, h - 6.5, -1.2), size: [w * 0.5, 6.6, 4.2] }))
    const rim: Point[] = [...Array.from({ length: 9 }, (_, i) => top(i / 8)), ...Array.from({ length: 13 }, (_, i) => bottom(1 - (i + 1) / 14))]
    const loop = new CatmullRomCurve3(rim.map(([x, y]) => new Vector3(...on(x, y, 0.8))), true)
    parts.push(part(new TubeGeometry(loop, 36, 2.9, 6, true), INK))
  }
  if (kind === "laugh") laugh(22, 24)
  else if (kind === "roar") laugh(27, 30)
  else if (kind === "hmm") line([[-13, 3], [-6.5, -1.5], [0, 1], [6.5, 2.6], [13, -2]])
  else if (kind === "sad") line(bow(-14, 9, 0, -8, 14, 9))
  else if (kind === "sly") { line(bow(-19, -1, 4, 15, 21, -8)); fang(11.5, 9, 12) }
  else [
    () => line(bow(-14, -3, 0, 11, 14, -3)),
    () => { for (const x of [-3.1, 3.1]) parts.push(part(new ExtrudeGeometry(rounded(5.6, 11), { depth: 2, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 2 }), "#ffffff", { at: on(x, 10, 0) })); line(bow(-15, -1, 0, 11, 15, -1)) },
    () => { fang(-9.5, 8, 12); fang(9.5, 8, 12); line(bow(-20, -2, 0, 10, 20, -2)) },
    () => line([[-16, -3], [-12, 1.8], [-7, 3], [-2.5, 1.4], [0, -1], [2.5, 1.4], [7, 3], [12, 1.8], [16, -3]]),
    () => {
      const o = join([part(ball(20, 14), INK, { size: [10, 11.5, 3] }), part(ball(18, 12), "#5e0f22", { at: [0, 0, 1.6], size: [6.8, 8.2, 1.9] }), part(ball(12, 8), "#d8506a", { at: [0, -4.6, 2.2], size: [4.2, 2.8, 1.7] })])
      const slope = Math.atan2(front(0, middle + 2) - front(0, middle - 6), 8)
      parts.push(o.rotateX(slope).translate(...on(0, 2, -0.8)))
    }
  ][smile]()
  return join(parts)
}

function rounded(w: number, h: number) {
  const s = new Shape(), r = 1.8, x = w / 2, y = h / 2
  return s.moveTo(-x, y).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y).closePath() as Shape
}
