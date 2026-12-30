import { Controller } from "@hotwired/stimulus"
import { fitFrame } from "controllers/email/frame"

// Shows an email as on a computer or a phone, by day or in dark mode.
export default class extends Controller {
  static targets = ["email", "frame", "size", "dark"]

  connect() {
    this.sizes = new ResizeObserver(() => this.fit())
    this.sizes.observe(this.frameTarget)
    this.fit()
  }

  disconnect() {
    this.sizes.disconnect()
  }

  resize({ currentTarget }) {
    this.sizeTargets.forEach((key) => key.setAttribute("aria-pressed", key === currentTarget))
    this.frameTarget.dataset.size = currentTarget.dataset.size
    this.fit()
  }

  dark({ currentTarget }) {
    const on = currentTarget.getAttribute("aria-pressed") !== "true"
    currentTarget.setAttribute("aria-pressed", on)
    const address = new URL(this.emailTarget.src)
    on ? address.searchParams.set("dark", "1") : address.searchParams.delete("dark")
    this.emailTarget.src = address
  }

  fit() {
    fitFrame(this.emailTarget, this.frameTarget, this.frameTarget.dataset.size)
  }
}
