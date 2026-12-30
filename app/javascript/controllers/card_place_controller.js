import { Controller } from "@hotwired/stimulus"

// The row of cards in a solo timeline. Keeps the chosen place, or the card that was just won, in view.
export default class extends Controller {
  static targets = ["row"]

  connect() {
    const won = this.element.querySelector(".is-won")
    if (won) this.center(won, "auto")
  }

  show(event) {
    this.center(event.target.closest("label"), matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth")
  }

  center(item, behavior) {
    const row = this.hasRowTarget ? this.rowTarget : this.element
    // Its place counts once it is as wide as a card.
    requestAnimationFrame(() => {
      const box = item.getBoundingClientRect()
      const frame = row.getBoundingClientRect()
      row.scrollBy({ left: box.left + box.width / 2 - frame.left - frame.width / 2, behavior })
    })
  }
}
