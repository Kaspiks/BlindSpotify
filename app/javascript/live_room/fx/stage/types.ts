import type { Stem } from "../../tv/cards"

export type StageScene = "menu" | "lobby" | "loading" | "guess" | "table" | "steal" | "reveal" | "finish"
export type StagePart = "on" | "off" | "boost"
export type StageHit = "join" | "start" | "card" | "steal" | "wrong" | "reveal" | "points" | "win" | "coin" | "coins-clear"

/** `x` and `y` are places on the screen, 0 to 1 from the top left. `colour` is any CSS hex colour. `size` is only for coins: height as a share of the screen. */
export type StageHitOptions = { x?: number; y?: number; colour?: string; size?: number }

export type StageMood = "idle" | "listening" | "guessing" | "happy" | "sad" | "stealing" | "winner"
/** Where a player stands: middle of the feet and height as shares of the screen (y from the top), or on a podium. */
export type StageSpot = { x: number; y: number; size: number } | "podium-1" | "podium-2" | "podium-3"
/** One player on the stage. `seed` is the name the Jammer is made from; `active` gets the light. */
export type StageActor = { seed: string; mood?: StageMood; active?: boolean; spot: StageSpot }
/** The cover picture, thrown in when the slats fly open. Middle and height as shares of the screen. */
export type StageCover = { url: string; x: number; y: number; size: number }

export type StageState = {
  scene: StageScene
  /** One value for each slat, top to bottom (SLATS order), 0 to 1. Read on every frame. */
  levels: () => ArrayLike<number>
  parts: Partial<Record<Stem, StagePart>>
  /** 0 calm to 1 last seconds. */
  intensity: number
  /** Names painted on the slats, top to bottom. Leave out for bare slats. */
  labels?: readonly string[]
  cast?: readonly StageActor[]
  cover?: StageCover
}
