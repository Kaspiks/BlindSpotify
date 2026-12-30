import { Controller } from "@hotwired/stimulus"

const TICK = 16
// Where the ruler rests until somebody touches it.
const REST = 1990

// A year on a long ruler that scrolls, for solo games. The same as controller/YearDial.tsx in rooms. The number field is
// what is sent, so typing works as well.
export default class extends Controller {
  static targets = ["input", "ruler", "decade"]
  static values = { first: Number, last: Number }

  connect() {
    this.turnTo(REST, "auto")
  }

  disconnect() {
    clearTimeout(this.settling)
  }

  get year() {
    const year = Number(this.inputTarget.value)
    return year >= this.firstValue && year <= this.lastValue ? year : null
  }

  // The ruler moved. Only a hand on it changes the year.
  turn() {
    const at = this.clamp(this.firstValue + Math.round(this.rulerTarget.scrollLeft / TICK))
    if (this.goal != null) {
      if (at === this.goal) this.goal = null
    } else if (at !== this.year) {
      this.write(at)
    }
  }

  grab(event) {
    this.goal = null
    if (event.pointerType !== "mouse" || event.button > 0) return
    this.mouse = { x: event.clientX, left: this.rulerTarget.scrollLeft }
    this.rulerTarget.setPointerCapture(event.pointerId)
    this.rulerTarget.dataset.held = ""
  }

  drag(event) {
    if (this.mouse) this.rulerTarget.scrollLeft = this.mouse.left - (event.clientX - this.mouse.x)
  }

  drop() {
    this.mouse = null
    delete this.rulerTarget.dataset.held
  }

  type() {
    this.inputTarget.value = this.inputTarget.value.replace(/\D/g, "").slice(0, 4)
    if (this.year != null) this.turnTo(this.year)
    this.mark()
  }

  select() {
    this.inputTarget.select()
  }

  step(event) {
    const by = { ArrowDown: -1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[event.key]
    if (!by) return
    event.preventDefault()
    this.choose((this.year ?? REST) + by, "auto")
  }

  jump(event) {
    this.choose(Number(event.currentTarget.dataset.decade) + 5)
  }

  choose(year, behavior) {
    this.write(this.clamp(year))
    this.turnTo(this.year, behavior)
  }

  write(year) {
    this.inputTarget.value = year
    this.mark()
  }

  mark() {
    this.decadeTargets.forEach((key) => key.setAttribute("aria-pressed", this.year != null && Math.floor(this.year / 10) * 10 === Number(key.dataset.decade)))
  }

  turnTo(year, behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") {
    const left = (year - this.firstValue) * TICK
    this.goal = year
    this.rulerTarget.scrollTo({ left, behavior })
    // A slow phone may drop a smooth scroll half way; the needle must not contradict the number.
    clearTimeout(this.settling)
    this.settling = setTimeout(() => {
      if (this.goal !== year) return
      this.rulerTarget.scrollTo({ left, behavior: "auto" })
      this.goal = null
    }, 600)
  }

  clamp(year) {
    return Math.min(this.lastValue, Math.max(this.firstValue, year))
  }
}
