import { Controller } from "@hotwired/stimulus"

// A key that opens and closes a part of the page which is not right below it.
export default class extends Controller {
  static targets = ["key", "content"]

  toggle() {
    const open = this.contentTarget.hidden
    this.contentTarget.hidden = !open
    this.keyTarget.setAttribute("aria-expanded", open)
  }
}
