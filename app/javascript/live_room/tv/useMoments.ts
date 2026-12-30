import { useEffect, useRef, useState } from "react"
import type { Player, Round } from "../domain/types"
import { sfx, stageHit, usePhaseChange } from "../fx"
import type { CardPlay } from "./protocol"
import type { TvPhase } from "./TvScreen"

/** How long a wrong answer has the screen to itself before the steal slams in. The phones do not wait for it. */
const WRONG_BEAT_MS = 800
/** When a thrown card reaches the blind (.tv-throw in stage.css). */
export const CARD_LANDS_MS = 420
/** When the points land in the reveal (.tv-verdict in stage.css). */
export const POINTS_LAND_MS = 1300

/** True for `ms` after `id` became something new. Not for the value the screen opened with. */
export function useJust(id: string | undefined, ms: number): boolean {
  const [seen, setSeen] = useState(id)
  const fresh = id !== undefined && id !== seen
  useEffect(() => {
    if (id === seen) return
    if (id === undefined) return setSeen(id)
    const timer = window.setTimeout(() => setSeen(id), ms)
    return () => window.clearTimeout(timer)
  }, [id, seen, ms])
  return fresh
}

/** True while `on`, and at least `ms` from the moment it became true. */
export function useAtLeast(on: boolean, ms: number): boolean {
  const [held, setHeld] = useState(on)
  const since = useRef(0)
  useEffect(() => {
    if (on) {
      since.current = Date.now()
      return setHeld(true)
    }
    const timer = window.setTimeout(() => setHeld(false), Math.max(0, since.current + ms - Date.now()))
    return () => window.clearTimeout(timer)
  }, [on, ms])
  return on || held
}

/**
 * The sounds and hits that go with what happens in the game. It only watches: nothing here can hold the game up.
 * The stage does its own hit for a steal, a reveal and the finish, so those only get a sound.
 * What is special to the card modes is in CardGame.
 */
export function useMoments(phase: TvPhase, round: Round | null, players: Player[], plays: CardPlay[], cardGame: boolean): { wrong: boolean } {
  const wrongId = round?.guesses.filter((g) => g.isCorrect === false).at(-1)?.id
  const wrong = useJust(wrongId, WRONG_BEAT_MS)
  const timers = useRef<number[]>([])
  const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms))
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  usePhaseChange(players.length, (before, now) => {
    if (phase !== "lobby" || now <= before) return
    sfx("join")
    later(260, () => stageHit("join", { x: 0.7, y: 0.78 }))
  })

  usePhaseChange(plays.length, (before, now) => {
    if (now <= before) return
    later(CARD_LANDS_MS, () => {
      sfx("card")
      stageHit("card", { x: 0.78, y: 0.4 })
    })
  })

  usePhaseChange(wrongId, (_, id) => {
    if (!id) return
    sfx("wrong")
    stageHit("wrong", { x: 0.16, y: 0.4 })
  })

  usePhaseChange(phase, (before, now) => {
    if (now === "finding" && before === "lobby") {
      sfx("start")
      stageHit("start", { x: 0.5, y: 0.5 })
    } else if (now === "steal") {
      sfx("steal")
    } else if (now === "reveal") {
      sfx("reveal")
      if (cardGame || !round?.result?.winnerPlayerId) return
      later(POINTS_LAND_MS, () => {
        sfx("points")
        stageHit("points", { x: 0.42, y: 0.66 })
      })
    } else if (now === "finished" && players.some((p) => p.score > 0)) {
      sfx("win")
    }
  })

  return { wrong }
}
