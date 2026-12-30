import type { StageSpot } from "../fx/stage/types"
import { Jammer, type JammerMood } from "../ui"

type Props = {
  name: string
  mood?: JammerMood
  /** Stands on the 3D stage when there is one (useCast): anywhere in the layout, or on one of its podiums. */
  cast?: true | Extract<StageSpot, string>
  /** Gets the light. */
  active?: boolean
}

/** The character of the player with this name. The same name is the same character on phones and on the TV. */
export function Jam({ name, mood = "idle", cast, active }: Props) {
  const drawn = <Jammer seed={name} mood={mood} />
  if (!cast) return drawn
  return (
    <span
      className="tv-actor"
      data-cast={name}
      data-mood={mood}
      data-active={active || undefined}
      data-spot={cast === true ? undefined : cast}
    >
      {drawn}
    </span>
  )
}
