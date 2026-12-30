import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"
import type { StageCanvasProps } from "../fx/stage/StageCanvas"

type Cast = NonNullable<StageCanvasProps["cast"]>

/** A drawn character leaves some air in its box; a 3D one is as tall as it is told to be. */
const TALL = 0.86

/** Where an element will stand once its own movement is over: transforms do not count, only the layout does. */
function place(el: HTMLElement, root: HTMLElement) {
  let x = el.offsetWidth / 2
  let y = el.offsetHeight
  for (let at: HTMLElement | null = el; at && at !== root; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft
    y += at.offsetTop
  }
  const share = (n: number) => Math.round(n * 1000) / 1000
  return { x: share(x / root.offsetWidth), y: share(y / root.offsetHeight), size: share((el.offsetHeight / root.offsetHeight) * TALL) }
}

/**
 * The players who stand on the 3D stage. Every <Jam cast> keeps its place in the page, hidden, and this reads who stands where,
 * so the page's layout decides and both kinds of stage look the same.
 */
export function useCast(root: RefObject<HTMLElement | null>, on: boolean): Cast {
  const [cast, setCast] = useState<Cast>([])
  const known = useRef("[]")

  const read = useCallback(() => {
    const el = root.current
    const next = !on || !el
      ? []
      : [...el.querySelectorAll<HTMLElement>("[data-cast]")].map((actor) => ({
          seed: actor.dataset.cast!,
          mood: actor.dataset.mood,
          active: actor.dataset.active !== undefined || undefined,
          spot: actor.dataset.spot ?? place(actor, el)
        }))
    const key = JSON.stringify(next)
    if (key === known.current) return
    known.current = key
    setCast(next as Cast)
  }, [root, on])

  // After every render, because any of them may move somebody.
  useLayoutEffect(read)
  useEffect(() => {
    window.addEventListener("resize", read)
    void document.fonts.ready.then(read)
    return () => window.removeEventListener("resize", read)
  }, [read])

  return cast
}
