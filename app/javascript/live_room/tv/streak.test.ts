import { describe, expect, it } from "vitest"
import type { Round, RoundResultKind } from "../domain/types"
import { streakOf } from "./streak"

const played = (activePlayerId: string, kind: RoundResultKind, winnerPlayerId?: string) =>
  ({ activePlayerId, result: { kind, winnerPlayerId, pointsAwarded: {} } }) as unknown as Round

describe("streakOf", () => {
  it("counts a player's own turns in a row, whoever played in between", () => {
    const history = [
      played("a", "no_points"),
      played("a", "main_correct", "a"),
      played("b", "no_points"),
      played("a", "main_correct", "a")
    ]
    expect(streakOf("a", history)).toBe(2)
    expect(streakOf("b", history)).toBe(0)
  })

  it("ends when somebody steals the turn, and ignores rounds that were called off", () => {
    expect(streakOf("a", [played("a", "main_correct", "a"), played("a", "steal_correct", "b")])).toBe(0)
    expect(streakOf("a", [played("a", "main_correct", "a"), played("a", "aborted")])).toBe(1)
    expect(streakOf("b", [played("a", "steal_correct", "b")])).toBe(0)
  })
})
