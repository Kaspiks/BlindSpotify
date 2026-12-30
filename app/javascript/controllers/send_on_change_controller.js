import { Controller } from "@hotwired/stimulus"

// Sends the form as soon as something in it is changed.
//   form data-controller="send-on-change" data-action="change->send-on-change#send"
export default class extends Controller {
  send(event) {
    // A search field also reports a change when it is left; Enter or the button sends that.
    if (event.target.type === "search") return
    this.element.requestSubmit()
  }
}
