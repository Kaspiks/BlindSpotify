import { Controller } from "@hotwired/stimulus"
import { installPressFeedback } from "controllers/fx/press"

// On <html>: every button and row tips while it is pressed. Styles are in motion.css.
export default class extends Controller {
  connect() {
    this.uninstall = installPressFeedback()
  }

  disconnect() {
    this.uninstall?.()
  }
}
