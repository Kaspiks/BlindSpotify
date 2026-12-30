import { BufferAttribute, BufferGeometry } from "three"

/**
 * A box with round edges. `along` cuts the long side so it can bend; `bow` curves the front and back a little, the
 * way a real blind slat is rolled, which is what makes a highlight run along it.
 */
export function roundedBox(w: number, h: number, d: number, radius: number, { along = 1, bow = 0, bend = 4 } = {}): BufferGeometry {
  const hx = w / 2 - radius, hy = h / 2 - radius, hz = d / 2 - radius
  const middle = bow ? [0.7, 0.4, 0.13, -0.13, -0.4, -0.7] : []
  // Once round the cross-section: front top, back top, back bottom, front bottom.
  const around: [number, number, number, number][] = []
  for (const [cy, cz, from] of [[1, 1, 0], [1, -1, 90], [-1, -1, 180], [-1, 1, 270]] as const) {
    if (cy < 0 && cz < 0) for (const m of middle) around.push([m, -1, 0, -1])
    for (let i = 0; i <= bend; i++) {
      const a = ((from + (90 * i) / bend) * Math.PI) / 180
      around.push([cy, cz, Math.sin(a), Math.cos(a)])
    }
  }
  for (const m of [...middle].reverse()) around.push([m, 1, 0, 1])
  const rings: { x: number; out: number; r: number; cap?: boolean }[] = [{ x: -1, out: -1, r: 0, cap: true }]
  for (let i = 0; i <= bend; i++) rings.push({ x: -1, out: -Math.cos(((Math.PI / 2) * i) / bend), r: Math.sin(((Math.PI / 2) * i) / bend) })
  for (let i = 1; i < along; i++) rings.push({ x: -1 + (2 * i) / along, out: 0, r: 1 })
  for (let i = 0; i <= bend; i++) rings.push({ x: 1, out: Math.sin(((Math.PI / 2) * i) / bend), r: Math.cos(((Math.PI / 2) * i) / bend) })
  rings.push({ x: 1, out: 1, r: 0, cap: true })

  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  for (const ring of rings)
    for (const [cy, cz, ny, nz] of around) {
      const k = ring.cap ? 0 : 1
      const x = ring.x * hx + ring.out * radius, y = k * cy * hy + ny * ring.r * radius
      const e = (2 * y) / h, curve = bow * (1 - e * e), slope = (bow * 4 * y) / (h * h)
      const n = [ring.out, ny * ring.r + nz * ring.r * slope * 2, nz * ring.r], size = Math.hypot(...n) || 1
      position.push(x, y, k * cz * hz + nz * ring.r * radius + curve)
      normal.push(n[0]! / size, n[1]! / size, n[2]! / size)
      uv.push(x / w + 0.5, y / h + 0.5)
    }
  const n = around.length
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < n; i++) {
      const a = r * n + i, b = r * n + ((i + 1) % n)
      index.push(a, a + n, b, b, a + n, b + n)
    }
  const box = new BufferGeometry()
  box.setAttribute("position", new BufferAttribute(new Float32Array(position), 3))
  box.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3))
  box.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2))
  box.setIndex(index)
  return box
}
