// Celebration: slats in the five colours are thrown up and fall away, turning as they go.
// Shared by the live room (React) and the Rails pages. Removes itself; at most one at a time.
const TONES = ["drums", "bass", "guitar", "melody", "vocals"]
const MAX_PIECES = 36
let current = null

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** @param {{ pieces?: number, from?: "sides" | "bottom" }} [options] */
export function slatBurst({ pieces = 28, from = "sides" } = {}) {
  if (prefersReducedMotion() || document.hidden || !Element.prototype.animate) return () => {}
  current?.()

  const width = window.innerWidth
  const height = window.innerHeight
  const box = document.createElement("div")
  box.className = "slat-burst"
  box.setAttribute("aria-hidden", "true")
  const count = Math.min(pieces, MAX_PIECES)
  const unit = Math.max(width, height) / 100
  const animations = []

  for (let i = 0; i < count; i++) {
    const outer = document.createElement("span")
    const slat = document.createElement("b")
    slat.style.width = `${unit * (5 + Math.random() * 7)}px`
    slat.style.height = `${unit * (0.9 + Math.random() * 0.7)}px`
    slat.style.background = `var(--color-${TONES[i % TONES.length]})`
    outer.append(slat)
    box.append(outer)

    const left = i % 2 === 0
    const startX = from === "sides" ? (left ? -unit * 12 : width) : width * (0.1 + Math.random() * 0.8)
    const travel = from === "sides" ? (left ? 1 : -1) * width * (0.2 + Math.random() * 0.62) : (Math.random() - 0.5) * width * 0.5
    const startY = from === "sides" ? height * (0.7 + Math.random() * 0.3) : height
    const peakY = height * (0.04 + Math.random() * 0.4)
    const duration = 1700 + Math.random() * 900
    const delay = (i / count) * 260
    const timing = { duration, delay, fill: "both" }
    const tilt = Math.random() * 40 - 20

    // Sideways speed stays even while height slows, stops and falls: that is what makes it read as thrown.
    animations.push(
      outer.animate([{ transform: `translateX(${startX}px)` }, { transform: `translateX(${startX + travel}px)` }], timing),
      slat.animate(
        [
          { transform: `translateY(${startY}px) rotate(${tilt}deg) rotateX(0deg)`, easing: "cubic-bezier(0.15, 0.6, 0.35, 1)" },
          { transform: `translateY(${peakY}px) rotate(${tilt * 1.6}deg) rotateX(${360 + Math.random() * 200}deg)`, offset: 0.4, easing: "cubic-bezier(0.5, 0, 0.85, 0.55)" },
          { transform: `translateY(${height + unit * 8}px) rotate(${tilt * 2.4}deg) rotateX(${900 + Math.random() * 360}deg)` }
        ],
        timing
      )
    )
  }

  const stop = () => {
    animations.forEach((a) => a.cancel())
    box.remove()
    if (current === stop) current = null
  }
  document.body.append(box)
  current = stop
  Promise.all(animations.map((a) => a.finished)).then(stop, () => {})
  return stop
}
