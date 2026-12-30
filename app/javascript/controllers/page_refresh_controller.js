import { Controller } from "@hotwired/stimulus"

// Looks again every few seconds while something is under way.
export default class extends Controller {
  static values = { seconds: { type: Number, default: 5 } }

  connect() {
    this.timer = setInterval(() => {
      if (!document.hidden) window.Turbo.visit(location.href, { action: "replace" })
    }, this.secondsValue * 1000)
  }

  disconnect() {
    clearInterval(this.timer)
  }
}
