import type { PointerEvent } from "react"

/** A card leans towards the finger or the mouse. Only two CSS variables change, so it costs nothing to draw. */
export const tilt = {
  onPointerMove(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty("--ry", `${(((e.clientX - box.left) / box.width - 0.5) * 22).toFixed(1)}deg`)
    e.currentTarget.style.setProperty("--rx", `${((0.5 - (e.clientY - box.top) / box.height) * 18).toFixed(1)}deg`)
  },
  onPointerLeave: level,
  onPointerCancel: level,
  onPointerUp(e: PointerEvent<HTMLElement>) {
    if (e.pointerType !== "mouse") level(e)
  }
}

function level(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty("--ry")
  e.currentTarget.style.removeProperty("--rx")
}
