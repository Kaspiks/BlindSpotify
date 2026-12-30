import type { Round } from "../domain/types"

/**
 * How many of their own turns in a row a player has answered right, up to now. Only for show: it changes no points.
 * Rounds they stole in, or that were called off, neither add to it nor end it.
 */
export function streakOf(playerId: string, history: readonly Round[]): number {
  let streak = 0
  for (const round of [...history].reverse()) {
    if (round.activePlayerId !== playerId || !round.result || round.result.kind === "aborted") continue
    if (round.result.kind !== "main_correct") break
    streak += 1
  }
  return streak
}
