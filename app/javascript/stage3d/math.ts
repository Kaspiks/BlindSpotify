export type Vec3 = [number, number, number]

export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const smooth = (from: number, to: number, v: number) => {
  const k = clamp((v - from) / (to - from))
  return k * k * (3 - 2 * k)
}

/** Screen colour (#rrggbb) to linear light. */
export function light(hex: string): Vec3 {
  const n = parseInt(hex.replace("#", ""), 16)
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => ((c / 255 + 0.055) / 1.055) ** 2.4) as Vec3
}
