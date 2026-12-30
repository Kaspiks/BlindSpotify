import { Controller } from "@hotwired/stimulus"
import { prefersReducedMotion } from "controllers/fx/slat_burst"

// On <html>: when a link opens another page, the content turns in like a slat.
// Turbo has its own switch for this, but it waits for the animation before showing a further page,
// so this starts the transition itself and drops it as soon as anything else happens.
export default class extends Controller {
  connect() {
    this.onVisit = (event) => {
      this.action = event.detail.action
      this.transition?.skipTransition()
    }
    this.onStart = () => {
      this.from = window.location.pathname
    }
    this.onRender = (event) => this.turn(event)
    document.addEventListener("turbo:before-visit", this.onStart)
    document.addEventListener("turbo:visit", this.onVisit)
    document.addEventListener("turbo:before-render", this.onRender)
    this.from = window.location.pathname
  }

  disconnect() {
    document.removeEventListener("turbo:before-visit", this.onStart)
    document.removeEventListener("turbo:visit", this.onVisit)
    document.removeEventListener("turbo:before-render", this.onRender)
  }

  turn(event) {
    const { detail } = event
    const from = this.from
    this.from = window.location.pathname
    const isNewPage = this.action !== "restore" && detail.renderMethod !== "morph" && from !== window.location.pathname
    if (!isNewPage || this.transition || !document.startViewTransition || document.hidden || prefersReducedMotion()) return

    const root = document.documentElement
    const render = detail.render
    detail.render = async (currentBody, newBody) => {
      root.classList.add("is-page-turning")
      const transition = document.startViewTransition(() => render(currentBody, newBody))
      this.transition = transition
      transition.ready.catch(() => {})
      transition.finished.catch(() => {}).finally(() => {
        if (this.transition !== transition) return
        this.transition = null
        root.classList.remove("is-page-turning")
      })
      await transition.updateCallbackDone
    }
  }
}
