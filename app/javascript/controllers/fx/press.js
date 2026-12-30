// Keeps a pressed slat tipped for at least MIN_MS, so a quick tap is still seen.
// Which edge goes down depends on where it was pressed.
const PRESSABLE = ".btn, a.row, button.row, [data-press]"
const MIN_MS = 120

export function installPressFeedback(root = document) {
  let pressed = null
  let since = 0

  const release = () => {
    if (!pressed) return
    const el = pressed
    pressed = null
    window.setTimeout(() => el.classList.remove("is-pressed"), Math.max(0, MIN_MS - (performance.now() - since)))
  }
  const press = (event) => {
    if (event.button > 0) return
    const el = event.target instanceof Element ? event.target.closest(PRESSABLE) : null
    if (!el || el.matches(":disabled, [aria-disabled='true']")) return
    release()
    const box = el.getBoundingClientRect()
    el.style.setProperty("--press-dir", event.clientY < box.top + box.height / 2 ? "-1" : "1")
    el.classList.add("is-pressed")
    pressed = el
    since = performance.now()
  }

  const passive = { passive: true }
  root.addEventListener("pointerdown", press, passive)
  root.addEventListener("pointerup", release, passive)
  root.addEventListener("pointercancel", release, passive)
  return () => {
    release()
    root.removeEventListener("pointerdown", press)
    root.removeEventListener("pointerup", release)
    root.removeEventListener("pointercancel", release)
  }
}
