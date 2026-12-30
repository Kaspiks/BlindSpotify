import { Controller } from "@hotwired/stimulus"

// Opens the blind on a scanned card. The cover waits in a <template>, so it is not even loaded before that.
export default class extends Controller {
  static targets = ["revealButton", "revealedInfo", "cover"]

  reveal() {
    const round = this.element.querySelector("[data-song-round-mode-value]")
    const blind = this.element.querySelector("[data-round-blind]")
    if (blind && this.hasCoverTarget) {
      blind.querySelector(".blind-content")?.replaceChildren(this.coverTarget.content.cloneNode(true))
    }
    round?.setAttribute("data-song-round-mode-value", "day")
    round?.classList.add("is-revealed")
    blind?.classList.add("is-open")

    if (this.hasRevealedInfoTarget) {
      this.revealedInfoTarget.classList.remove("hidden")
      this.revealedInfoTarget.querySelector("h1")?.focus({ preventScroll: true })
    }
    if (this.hasRevealButtonTarget) {
      this.revealButtonTarget.disabled = true
      this.revealButtonTarget.classList.add("hidden")
    }
  }
}
