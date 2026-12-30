import { Controller } from "@hotwired/stimulus"
import { jammerSeed } from "controllers/fx/jammer"
import { liveStageFits } from "controllers/fx/live_stage"

// Turns the drawn Jammers on a stage into pictures of the same characters in 3D, as ui/Jammer.tsx does in rooms.
// The bundle loads when the page is idle and the Jammers are in view. If anything fails, the drawing stays.
const TYPING = 350
const made = new Map()
let able

function canDraw() {
  if (able !== undefined) return able
  if ((navigator.deviceMemory ?? 4) < 3 || navigator.connection?.saveData) return (able = false)
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true })
  gl?.getExtension("WEBGL_lose_context")?.loseContext()
  return (able = !!gl)
}

export default class extends Controller {
  connect() {
    this.url = document.querySelector('meta[name="stage3d"]')?.content
    if (!this.url || !this.jammers.length || navigator.connection?.saveData) return

    // Pictures made earlier in this visit go in at once.
    if (made.size) this.jammers.forEach((jammer) => this.show(jammer, made.get(this.keyOf(jammer))))
    this.changed = new MutationObserver(() => this.later(TYPING))
    this.changed.observe(this.element, { subtree: true, attributeFilter: ["data-seed"] })

    // On a large screen the live stage draws these players itself. Only if it gives up are pictures needed.
    this.hall = this.element.closest(".hall")
    if (this.hall?.querySelector('[data-controller~="menu-stage"]') && liveStageFits()) {
      this.onGaveUp = () => this.watch()
      this.hall.addEventListener("menu-stage:gave-up", this.onGaveUp)
    } else {
      this.watch()
    }
  }

  disconnect() {
    this.started = false
    this.changed?.disconnect()
    this.seen?.disconnect()
    clearTimeout(this.timer)
    if (this.onGaveUp) this.hall.removeEventListener("menu-stage:gave-up", this.onGaveUp)
  }

  get jammers() {
    return [...this.element.querySelectorAll("[data-seed] > .jammer")]
  }

  watch() {
    this.seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      this.seen.disconnect()
      const start = () => { this.started = this.element.isConnected; this.later(0) }
      if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 4000 })
      else setTimeout(start, 1200)
    }, { rootMargin: "100px" })
    this.seen.observe(this.element)
  }

  later(wait) {
    clearTimeout(this.timer)
    if (this.started) this.timer = setTimeout(() => this.upgrade(), wait)
  }

  async upgrade() {
    if (!canDraw()) return
    try {
      const { jammerImage } = await import(this.url)
      // The one on screen first, then the moods that wait for their turn.
      const order = this.jammers.sort((a, b) => (b.offsetWidth > 0) - (a.offsetWidth > 0))
      await Promise.all(order.map(async (jammer) => {
        const key = this.keyOf(jammer)
        if (!made.has(key)) made.set(key, await jammerImage(jammer.parentElement.dataset.seed, jammer.dataset.mood, this.size(jammer)))
        this.show(jammer, made.get(key), key)
      }))
    } catch (error) {
      console.warn("No 3D pictures, the drawings stay.", error)
    }
  }

  async show(jammer, url, key = this.keyOf(jammer)) {
    if (!url || jammer.querySelector("img")?.src === url) return
    const picture = new Image()
    picture.alt = ""
    picture.draggable = false
    picture.src = url
    await picture.decode().catch(() => {})
    // Somebody may have typed another name in the meantime.
    if (picture.naturalWidth && this.keyOf(jammer) === key) jammer.replaceChildren(picture)
  }

  keyOf(jammer) {
    return `${jammerSeed(jammer.parentElement.dataset.seed)}|${jammer.dataset.mood}|${this.size(jammer)}`
  }

  // One of three sizes, as in ui/jammerPicture.ts. A hidden Jammer is as large as the one on screen.
  size(jammer) {
    const width = jammer.offsetWidth || Math.max(0, ...this.jammers.map((other) => other.offsetWidth))
    const pixels = width * Math.min(window.devicePixelRatio || 1, 2.5)
    return pixels <= 160 ? 160 : pixels <= 320 ? 320 : 640
  }
}
