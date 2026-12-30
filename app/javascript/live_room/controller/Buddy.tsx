import { jammerSeed } from "../../controllers/fx/jammer.js"
import { Jammer, type JammerMood } from "../ui/Jammer"

export type Mood = JammerMood

/** A player's own character. Drawn from the name, so it is the same on the join page, every phone and the TV. */
export function Buddy({ player, mood, className = "" }: { player: { id?: string; name: string } | null | undefined; mood: Mood; className?: string }) {
  if (!player) return null
  return <Jammer seed={jammerSeed(player.name)} mood={mood} className={`buddy ${className}`} />
}
