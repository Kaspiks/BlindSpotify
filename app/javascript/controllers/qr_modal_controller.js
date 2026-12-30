import { Controller } from "@hotwired/stimulus"

// Shows one QR code in a native <dialog>, which handles Escape, focus and the backdrop.
export default class extends Controller {
  static targets = ["dialog", "image", "title", "downloadLink"]

  open(event) {
    event.preventDefault()
    const { url, title } = event.params

    this.imageTarget.src = url
    this.titleTarget.textContent = title || "QR code"
    this.downloadLinkTarget.href = url
    this.dialogTarget.showModal()
  }

  close() {
    this.dialogTarget.close()
  }

  closed() {
    this.imageTarget.removeAttribute("src")
  }

  closeOnBackdrop(event) {
    if (event.target === this.dialogTarget) this.close()
  }

  disconnect() {
    if (this.dialogTarget.open) this.dialogTarget.close()
  }
}
