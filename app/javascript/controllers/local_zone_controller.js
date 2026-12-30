import { Controller } from "@hotwired/stimulus"

// Times are meant as the clock on the wall shows them, so the form says which wall.
export default class extends Controller {
  static targets = ["zone", "name"]

  connect() {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (!zone) return
    this.zoneTargets.forEach((field) => (field.value = zone))
    this.nameTargets.forEach((name) => (name.textContent = zone.replaceAll("_", " ")))
  }
}
