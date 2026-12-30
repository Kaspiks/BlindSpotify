import { Controller } from "@hotwired/stimulus"

// Scan deck: capture from camera or upload image, POST to deck_scan, show tracks grouped by year.
export default class extends Controller {
  static values = {
    scanUrl: String,
    csrfToken: String
  }

  static targets = [
    "panel", "cameraVideo", "fileInput",
    "captureBtn", "uploadLabel", "loading", "result", "error", "yearGroup"
  ]

  connect() {
    this.stream = null
  }

  disconnect() {
    this.stopCamera()
  }

  openPanel() {
    if (this.hasPanelTarget) {
      this.panelTarget.classList.remove("hidden")
      // It opens under the buttons, which on a phone is below the screen.
      this.panelTarget.scrollIntoView({ block: "start" })
    }
    this.startCamera()
  }

  closePanel() {
    if (this.hasPanelTarget) this.panelTarget.classList.add("hidden")
    this.stopCamera()
    if (this.hasResultTarget) this.resultTarget.classList.add("hidden")
    if (this.hasErrorTarget) this.errorTarget.classList.add("hidden")
  }

  async startCamera() {
    if (!this.hasCameraVideoTarget) return
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      this.cameraVideoTarget.srcObject = this.stream
    } catch (e) {
      console.warn("Camera not available:", e)
      if (this.hasCaptureBtnTarget) this.captureBtnTarget.classList.add("hidden")
      this.showError("The camera is off or not allowed. You can use a photo.")
    }
  }

  stopCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop())
      this.stream = null
    }
    if (this.hasCameraVideoTarget && this.cameraVideoTarget.srcObject) {
      this.cameraVideoTarget.srcObject = null
    }
  }

  captureFromCamera() {
    if (!this.hasCameraVideoTarget || !this.cameraVideoTarget.srcObject) return
    const video = this.cameraVideoTarget
    const canvas = document.createElement("canvas")
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext("2d").drawImage(video, 0, 0)
    canvas.toBlob((blob) => this.submitImage(blob), "image/png", 0.92)
  }

  onFileSelected(event) {
    const file = event.target.files?.[0]
    if (!file || !file.type.startsWith("image/")) return
    this.submitImage(file)
    event.target.value = ""
  }

  async submitImage(blobOrFile) {
    const url = this.scanUrlValue
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content")
    if (!url) return

    this.setLoading(true)
    if (this.hasErrorTarget) this.errorTarget.classList.add("hidden")
    if (this.hasResultTarget) this.resultTarget.classList.add("hidden")

    const form = new FormData()
    form.append("image", blobOrFile)

    try {
      const res = await fetch(url, {
        method: "POST",
        body: form,
        headers: {
          "X-CSRF-Token": token || this.csrfTokenValue || "",
          "Accept": "application/json"
        }
      })
      const data = await res.json().catch(() => ({}))
      this.setLoading(false)

      if (!res.ok) {
        this.showError(data.error || "The scan did not work. Try another picture.")
        return
      }

      this.renderTracks(data.tracks || [])
    } catch (e) {
      this.setLoading(false)
      this.showError("The connection dropped. Try again.")
    }
  }

  setLoading(on) {
    if (this.hasLoadingTarget) {
      this.loadingTarget.classList.toggle("hidden", !on)
    }
    if (this.hasCaptureBtnTarget) this.captureBtnTarget.disabled = on
  }

  showError(message) {
    if (this.hasErrorTarget) {
      this.errorTarget.textContent = message
      this.errorTarget.classList.remove("hidden")
    }
  }

  renderTracks(tracks) {
    if (!this.hasResultTarget) return
    const byYear = {}
    tracks.forEach((t) => {
      const year = t.release_year != null ? String(t.release_year) : "Unknown year"
      if (!byYear[year]) byYear[year] = []
      byYear[year].push(t)
    })
    const years = Object.keys(byYear).sort((a, b) => {
      if (a === "Unknown year") return 1
      if (b === "Unknown year") return -1
      return Number(a) - Number(b)
    })

    let html = ""
    years.forEach((year) => {
      html += `<h3 class="title-md mt-6 mb-2">${escapeHtml(year)}</h3><ul class="rows">`
      byYear[year].forEach((t) => {
        html += `<li class="row"><strong class="title-sm tabular-nums">${escapeHtml(t.position)}</strong>`
        html += `<span class="min-w-0"><strong class="block">${escapeHtml(t.title)}</strong><span class="small text-fg-soft">${escapeHtml(t.artist_name)}</span></span></li>`
      })
      html += "</ul>"
    })
    this.resultTarget.innerHTML = html || '<p class="notice">No cards found. Lay them flat, add light and try again.</p>'
    this.resultTarget.classList.remove("hidden")
    this.resultTarget.scrollIntoView({ block: "nearest" })
  }
}

function escapeHtml(s) {
  const div = document.createElement("div")
  div.textContent = s
  return div.innerHTML
}
