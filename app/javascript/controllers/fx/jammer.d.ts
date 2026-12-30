export type JammerMood = "idle" | "listening" | "guessing" | "happy" | "sad" | "stealing" | "winner"
export const JAMMER_MOODS: JammerMood[]
export function jammerSeed(name: string | number): string
export function jammerSvg(seed: string | number, mood?: JammerMood): string
export function jammerPhase(seed: string | number): number

export type JammerBody = {
  d: string; face: number; up: number; w: number; wu: number; m: number; a: number; ay: number
  t: number; s: number; sy: number; f: number; hx: number; hy: number
}
export type JammerColour = Record<"c" | "l" | "k" | "r" | "b" | "bd" | "p", string>
export type JammerTraits = { body: JammerBody; colour: JammerColour } & Record<"kind" | "top" | "mark" | "pattern" | "eyes" | "smile", number>
export function jammerTraits(seed: string | number): JammerTraits
