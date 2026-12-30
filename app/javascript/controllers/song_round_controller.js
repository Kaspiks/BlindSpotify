import { Controller } from "@hotwired/stimulus"

const MODES = ["day", "night", "on-vocals"]

// One song on a solo screen. Puts the page in the right light (shut = night, open = day)
// and marks how far the round is, so the stylesheet can decide which button leads:
// data-round = fresh (not heard yet), playing, or heard.
export default class extends Controller {
  static values = { mode: String }

  connect() {
    this.element.dataset.round ||= "fresh"
    this.onPlay = () => this.mark("playing")
    this.onStop = () => { if (this.element.dataset.round === "playing") this.mark("heard") }
    // Media events do not bubble, so listen while they travel down.
    this.element.addEventListener("playing", this.onPlay, true)
    this.element.addEventListener("pause", this.onStop, true)
    this.element.addEventListener("ended", this.onStop, true)
  }

  disconnect() {
    this.element.removeEventListener("playing", this.onPlay, true)
    this.element.removeEventListener("pause", this.onStop, true)
    this.element.removeEventListener("ended", this.onStop, true)
  }

  modeValueChanged(mode) {
    if (!mode) return
    document.body.classList.remove(...MODES)
    document.body.classList.add(mode)
    const ground = getComputedStyle(document.body).getPropertyValue("--ground").trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ground)
  }

  mark(state) {
    this.element.dataset.round = state
  }
}
