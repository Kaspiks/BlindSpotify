import { Controller } from "@hotwired/stimulus"
import { liveStageFits } from "controllers/fx/live_stage"

// Menus show a still picture of the stage. On a large screen with a mouse the real 3D stage takes over once
// the page has nothing else to do. Everything works without it, so any failure just leaves the picture.
export default class extends Controller {
  static values = { cast: Array }

  connect() {
    const url = document.querySelector('meta[name="stage3d"]')?.content
    if (!url || !liveStageFits()) return

    this.wanted = true
    const start = () => this.wanted && this.mount(url)
    this.idle = window.requestIdleCallback ? requestIdleCallback(start, { timeout: 4000 }) : setTimeout(start, 1500)
  }

  disconnect() {
    this.wanted = false
    if (window.cancelIdleCallback) cancelIdleCallback(this.idle)
    else clearTimeout(this.idle)
    this.leave()
  }

  async mount(url) {
    try {
      const { mountMenuStage } = await import(url)
      if (!mountMenuStage || !this.wanted) return

      this.box = document.createElement("div")
      this.box.className = "hall-scene-live"
      this.element.append(this.box)
      this.stage = mountMenuStage(this.box, {
        cast: this.players(),
        onReady: () => this.hall.classList.add("is-live"),
        onFallback: () => this.giveUp()
      })
      const again = () => this.stage?.update?.({ cast: this.players() })
      this.resized = new ResizeObserver(again)
      this.resized.observe(this.element)
      // The demo's parts: a Jammer listens while its part plays.
      this.pressed = new MutationObserver(again)
      this.pressed.observe(this.hall, { subtree: true, attributeFilter: ["aria-pressed"] })
      // Pointing at "Play on phones" cheers the others up.
      const phones = this.hall.querySelector(".go-phones")
      for (const type of ["pointerenter", "pointerleave", "focus", "blur"]) phones?.addEventListener(type, again)
    } catch (error) {
      console.warn("The 3D stage did not start, the picture stays.", error)
      this.giveUp()
    }
  }

  giveUp() {
    this.leave()
    if (this.wanted) this.dispatch("gave-up")
  }

  leave() {
    this.resized?.disconnect()
    this.pressed?.disconnect()
    const stage = this.stage
    this.stage = null
    stage?.dispose?.()
    this.box?.remove()
    this.hall?.classList.remove("is-live")
  }

  get hall() {
    return this.element.closest(".hall")
  }

  // The 3D players stand exactly where the drawn ones do, so the page's own layout decides.
  players() {
    const room = this.element.getBoundingClientRect()
    return [...this.hall.querySelectorAll(".cast .jammer")].map((jammer, index) => {
      const box = jammer.getBoundingClientRect()
      const button = this.hall.querySelectorAll("[data-part]")[index]
      const cheer = jammer.closest(".cast-mate") && this.hall.querySelector(".go-phones:is(:hover, :focus-visible)")
      const mood = button ? (button.getAttribute("aria-pressed") === "true" ? "listening" : "idle") : cheer ? "happy" : jammer.dataset.mood
      return { seed: this.castValue[index], mood, spot: { x: (box.left + box.width / 2 - room.left) / room.width, y: (box.bottom - room.top) / room.height, size: box.height / room.height } }
    })
  }
}
