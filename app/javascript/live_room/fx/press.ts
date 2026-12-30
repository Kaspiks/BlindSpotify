import { useEffect } from "react"
// @ts-expect-error plain JavaScript, shared with the Rails pages
import { installPressFeedback } from "../../controllers/fx/press.js"

/** Once at the root: buttons and rows tip while they are pressed. */
export function usePressFeedback() {
  useEffect(() => installPressFeedback() as () => void, [])
}

/** Plays a one-shot class such as `fx-refuse` again on an element that may still have it. */
export function replay(el: HTMLElement | null, className: string) {
  if (!el) return
  el.classList.remove(className)
  void el.offsetWidth
  el.classList.add(className)
}
