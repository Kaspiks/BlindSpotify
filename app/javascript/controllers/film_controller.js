import { Controller } from "@hotwired/stimulus"

// The tutorial film: a cover until it plays, and steps that show where it is and jump there.
export default class extends Controller {
  static targets = ["video", "cover", "step", "word"]
  static values = { play: String, again: String }

  connect() {
    this.videoTarget.controls = false
    this.coverTarget.hidden = false
  }

  disconnect() {
    this.videoTarget.pause()
  }

  start() {
    this.play()
    this.videoTarget.focus()
  }

  jump({ currentTarget }) {
    const seconds = Number(currentTarget.dataset.seconds)
    const video = this.videoTarget
    const go = () => { video.currentTime = seconds }
    if (video.readyState >= 1) go()
    else video.addEventListener("loadedmetadata", go, { once: true })
    this.play()
    // On a phone the steps are below the film.
    const { top, bottom } = video.getBoundingClientRect()
    if (top < 0 || bottom > innerHeight) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches
      video.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" })
    }
  }

  play() {
    this.videoTarget.play().catch(() => {}) // The browser's own controls stay, so it can be tried again there.
  }

  playing() {
    this.videoTarget.controls = true
    this.coverTarget.hidden = true
  }

  paused() {
    this.follow()
  }

  ended() {
    this.videoTarget.controls = false
    this.coverTarget.hidden = false
    this.wordTarget.textContent = this.againValue
    this.mark(null)
  }

  follow() {
    const now = this.videoTarget.currentTime + 0.05
    this.mark(this.videoTarget.ended ? null : this.stepTargets.findLast((step) => Number(step.dataset.seconds) <= now))
  }

  mark(current) {
    this.stepTargets.forEach((step) => {
      if (step === current) step.setAttribute("aria-current", "step")
      else step.removeAttribute("aria-current")
    })
  }
}
