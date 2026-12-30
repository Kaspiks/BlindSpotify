import { describe, expect, it } from "vitest"
import { placeRow } from "./row"

const row = (count: number, song?: number | "waiting") => placeRow({ count, song, width: 76, card: 10, gap: 0.9 })

describe("placeRow", () => {
  it("puts a few cards side by side in the middle", () => {
    const { cards, strip } = row(3)
    expect(strip).toBeNull()
    expect(cards[1]! - cards[0]!).toBeCloseTo(10.9)
    expect(cards[0]! + (cards[2]! + 10)).toBeCloseTo(76)
  })

  it.each([0, 1, 6, 10, 14])("keeps %i cards and the song on the screen, wherever it goes", (count) => {
    for (const song of ["waiting" as const, ...Array.from({ length: count + 1 }, (_, i) => i)]) {
      const at = row(count, song)
      expect(Math.min(...at.cards, at.song!)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...at.cards, at.song!) + 10).toBeLessThanOrEqual(76.001)
    }
  })

  it("never covers the card after the song", () => {
    for (let slot = 0; slot < 10; slot++) {
      const at = row(10, slot)
      expect(at.cards[slot]! - at.song!).toBeGreaterThanOrEqual(10)
    }
  })

  it("moves only the cards after the gap", () => {
    expect(row(10, 4).cards.slice(0, 4)).toEqual(row(10, 9).cards.slice(0, 4))
    expect(row(10, 4).strip).toBe(row(10, 0).strip)
  })
})
