import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react"
import { type JammerMood, jammerPhase, jammerSvg } from "../../controllers/fx/jammer.js"
import { jammerPicture, madePicture, pictureSize } from "./jammerPicture"

export type { JammerMood }

type Props = {
  /** The player's displayName. The same name is the same character everywhere, also before joining. */
  seed: string | number
  mood?: JammerMood
  /** Side of the square it stands in: a number of pixels or any CSS length. Or size it with className. */
  size?: number | string
  className?: string
}

/**
 * A player's character. Its feet stand on the bottom edge of its box. Always put the player's name next to it.
 * It starts as the drawing and becomes a picture of the same character in 3D where the page and the device allow it.
 */
export function Jammer({ seed, mood = "idle", size, className = "" }: Props) {
  const box = useRef<HTMLSpanElement>(null)
  const [picture, setPicture] = useState<{ seed: string | number; url: string }>()
  useEffect(() => {
    const width = box.current?.offsetWidth
    if (!width) return
    const pixels = pictureSize(width), made = madePicture(seed, mood, pixels)
    if (made) return setPicture({ seed, url: made })
    let left = false
    jammerPicture(seed, mood, pixels).then((url) => { if (url && !left) setPicture({ seed, url }) })
    return () => { left = true }
  }, [seed, mood])

  // Between two moods the last picture stays, so the character never flips back to the drawing.
  const shown = picture?.seed === seed ? picture.url : undefined
  // The drawing comes from our own data; the seed only chooses parts and is never printed.
  const drawing = useMemo(() => (shown ? undefined : { __html: jammerSvg(seed, mood) }), [seed, mood, shown])
  const props = {
    ref: box, className: `jammer ${className}`, "data-mood": mood, "aria-hidden": true,
    style: { "--phase": jammerPhase(seed), ...(size != null && { width: size }) } as CSSProperties
  }
  return shown ? <span {...props} key="picture"><img src={shown} alt="" draggable={false} /></span> : <span {...props} key="drawing" dangerouslySetInnerHTML={drawing} />
}
