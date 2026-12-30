import { Controller } from "@hotwired/stimulus"

const size = (bytes) => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${Math.round(bytes / 1048576)} MB`)

// Lists the recordings picked for an import, and says what is wrong with them before a long upload.
export default class extends Controller {
  static targets = ["input", "drop", "list", "row", "total", "error", "submit"]
  static values = { types: Array, maxFiles: Number, maxBytes: Number, text: Object }

  connect() {
    this.files = [...this.inputTarget.files]
    this.draw()
  }

  // The picker replaces its files each time; here they add up.
  add() {
    this.take([...this.inputTarget.files])
  }

  over(event) {
    if (!event.dataTransfer?.types.includes("Files")) return
    event.preventDefault()
    this.dropTarget.toggleAttribute("data-over", true)
  }

  leave(event) {
    if (!this.dropTarget.contains(event.relatedTarget)) this.dropTarget.removeAttribute("data-over")
  }

  drop(event) {
    event.preventDefault()
    this.dropTarget.removeAttribute("data-over")
    this.take([...event.dataTransfer.files])
  }

  remove({ params }) {
    this.files.splice(params.index, 1)
    this.draw()
    ;(this.listTarget.querySelectorAll("button")[Math.min(params.index, this.files.length - 1)] ?? this.inputTarget).focus()
  }

  take(files) {
    const known = new Set(this.files.map((f) => `${f.name}/${f.size}`))
    this.files.push(...files.filter((f) => !known.has(`${f.name}/${f.size}`)))
    this.draw()
  }

  draw() {
    const sent = new DataTransfer()
    this.files.forEach((file) => sent.items.add(file))
    this.inputTarget.files = sent.files

    this.listTarget.replaceChildren(...this.files.map((file, index) => this.row(file, index)))
    this.listTarget.hidden = !this.files.length

    const bytes = this.files.reduce((sum, file) => sum + file.size, 0)
    const text = this.textValue
    this.totalTarget.hidden = !this.files.length
    this.totalTarget.textContent = `${this.files.length} / ${this.maxFilesValue}, ${size(bytes)} / ${size(this.maxBytesValue)}`
    const problem = this.files.some((f) => !this.playable(f)) ? text.type
      : this.files.length > this.maxFilesValue ? text.count
      : bytes > this.maxBytesValue ? text.size : ""
    this.errorTarget.textContent = problem
    this.errorTarget.hidden = !problem
    this.submitTarget.disabled = Boolean(problem)
  }

  row(file, index) {
    const row = this.rowTarget.content.firstElementChild.cloneNode(true)
    const [artist, title] = file.name.replace(/\.[^.]+$/, "").split(/\s+[-–—]\s+(.*)/)
    row.querySelector("[data-name]").textContent = title || file.name
    row.querySelector("[data-note]").textContent = !this.playable(file) ? this.textValue.type : title ? artist : this.textValue.tags
    row.querySelector("[data-size]").textContent = size(file.size)
    row.toggleAttribute("data-bad", !this.playable(file))
    const button = row.querySelector("button")
    button.setAttribute("aria-label", `${button.getAttribute("aria-label")} ${file.name}`)
    button.setAttribute("data-source-files-index-param", index)
    return row
  }

  playable(file) {
    return file.size > 0 && this.typesValue.some((type) => file.name.toLowerCase().endsWith(type))
  }
}
