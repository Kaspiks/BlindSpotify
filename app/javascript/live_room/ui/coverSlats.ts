/** Order of the slats from top to bottom, everywhere. Not the order of the rainbow, on purpose. */
export const SLATS = ["drums", "vocals", "bass", "melody", "guitar"] as const

const HEIGHTS = [1, 2, 3, 5, 8]

/** Same seed, same picture. Must match cover_slats in app/helpers/design_helper.rb. */
export function coverSlats(seed: string | number): { tone: string; height: number }[] {
  let n = 7
  for (const c of String(seed)) n = (n * 31 + c.codePointAt(0)!) % 1_000_003
  const tones: string[] = [...SLATS]
  return SLATS.map((_, i) => ({
    tone: tones.splice(Math.floor(n / 3 ** i) % tones.length, 1)[0]!,
    height: HEIGHTS[Math.floor(n / 5 ** i) % 5]!
  }))
}
