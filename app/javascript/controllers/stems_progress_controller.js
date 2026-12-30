import { Controller } from "@hotwired/stimulus"

// Follows the splitting of a playlist's songs into stems, and reloads the page when it ends.
export default class extends Controller {
  static values = { url: String, list: String }
  static targets = ["bar", "text"]

  connect() {
    this.timer = setInterval(() => this.check(), 5000)
  }

  disconnect() {
    clearInterval(this.timer)
  }

  async check() {
    const response = await fetch(this.urlValue).catch(() => null)
    if (!response?.ok) return
    const { stems } = await response.json()
    this.barTarget.style.setProperty("--value", stems.ready / Math.max(stems.total, 1))
    this.barTarget.setAttribute("aria-valuenow", stems.ready)
    const changed = this.textTarget.textContent !== String(stems.ready)
    this.textTarget.textContent = stems.ready
    if (!stems.running) {
      clearInterval(this.timer)
      window.location.reload()
    } else if (changed) {
      await this.refreshSongs()
    }
  }

  // Shows which songs are done, unless somebody is listening to one or has its stems open.
  async refreshSongs() {
    const list = document.getElementById(this.listValue)
    const busy = () => list?.querySelector("[aria-expanded=true], [data-audio-preview-target=pauseIcon]:not(.hidden)")
    if (!list || busy()) return
    const response = await fetch(window.location.href).catch(() => null)
    if (!response?.ok) return
    const page = new DOMParser().parseFromString(await response.text(), "text/html")
    const fresh = page.getElementById(this.listValue)
    if (fresh && !busy()) list.replaceChildren(...fresh.childNodes)
  }
}
