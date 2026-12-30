import { Controller } from "@hotwired/stimulus"
import { prefersReducedMotion } from "controllers/fx/slat_burst"

// Counts up to a number when it first comes into view. The page already holds the final number,
// so it is right without this script.
export default class extends Controller {
  static values = { to: Number, from: { type: Number, default: 0 }, duration: { type: Number, default: 700 } }

  connect() {
    this.final = this.element.textContent
    if (prefersReducedMotion() || !this.toValue || !("IntersectionObserver" in window)) return
    this.observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      this.observer.disconnect()
      this.run()
    })
    this.observer.observe(this.element)
  }

  disconnect() {
    this.observer?.disconnect()
    cancelAnimationFrame(this.frame)
    // Turbo keeps a copy of the page: leave the real number in it.
    this.element.textContent = this.final
  }

  run() {
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / this.durationValue)
      if (t === 1) {
        this.element.textContent = this.final
        return
      }
      const eased = 1 - (1 - t) ** 4
      this.element.textContent = Math.round(this.fromValue + (this.toValue - this.fromValue) * eased)
      this.frame = requestAnimationFrame(step)
    }
    step(start)
  }
}
