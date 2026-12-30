import { Controller } from "@hotwired/stimulus"
import { slatBurst } from "controllers/fx/slat_burst"

const AFTER_KEY = "fx:after"
const OPEN_MS = 520 + 4 * 60

// Opens and shuts a blind (see DESIGN.md). Also plays the "import finished" and winner moments on Rails pages.
export default class extends Controller {
  static values = {
    openOnLoad: Boolean,
    burst: Boolean,
    after: String
  }

  connect() {
    // Turbo shows a stored copy of the page first; play only on the real one.
    if (document.documentElement.hasAttribute("data-turbo-preview")) return
    if (this.hasAfterValue && this.afterValue) this.playAfter()
    if (this.openOnLoadValue) this.wait(this.open, 120)
    if (this.burstValue) {
      this.wait(() => { this.stopBurst = slatBurst() }, this.openOnLoadValue ? 120 + OPEN_MS : 120)
      this.burstValue = false
    }
  }

  disconnect() {
    this.timers?.forEach(clearTimeout)
    this.timers = []
    this.stopBurst?.()
  }

  open = () => {
    this.element.classList.remove("is-ajar", "is-refusing")
    this.element.classList.add("is-open")
    this.wait(() => this.dispatch("opened"), OPEN_MS)
  }

  shut = () => {
    this.element.classList.remove("is-open")
    this.wait(() => this.dispatch("shut"), OPEN_MS)
  }

  toggle() {
    this.element.classList.contains("is-open") ? this.shut() : this.open()
  }

  refuse() {
    this.element.classList.remove("is-refusing")
    void this.element.offsetWidth
    this.element.classList.add("is-refusing")
    this.wait(() => this.element.classList.remove("is-refusing"), 700)
  }

  // Something finished just before the page reloaded, such as an import.
  playAfter() {
    let waiting = null
    try {
      waiting = sessionStorage.getItem(AFTER_KEY)
      if (waiting === this.afterValue) sessionStorage.removeItem(AFTER_KEY)
    } catch {
      return
    }
    if (waiting !== this.afterValue) return
    if (this.element.classList.contains("blind")) {
      this.wait(this.open, 120)
    } else {
      this.element.classList.add("fx-accept")
      this.element.addEventListener("animationend", () => this.element.classList.remove("fx-accept"), { once: true })
    }
  }

  wait(fn, ms) {
    this.timers ??= []
    this.timers.push(setTimeout(fn, ms))
  }
}
