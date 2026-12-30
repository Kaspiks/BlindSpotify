import { Controller } from "@hotwired/stimulus"
import { jammerPhase, jammerSvg } from "controllers/fx/jammer"

// Joining, signing up and the profile: your Jammer changes while you type, and it is the one the room will show,
// because rooms draw it from the same name.
export default class extends Controller {
  static targets = ["name", "stage"]

  connect() {
    this.draw()
  }

  draw() {
    const seed = this.nameTarget.value.trim().toLowerCase()
    if (seed === this.seed) return

    this.seed = seed
    // Others may stand next to it.
    const jammer = this.stageTarget.querySelector(".cast-own .jammer") ?? this.stageTarget.querySelector(".jammer")
    if (!jammer) return

    const mood = seed ? "happy" : "idle"
    jammer.dataset.mood = mood
    jammer.style.setProperty("--phase", jammerPhase(seed || "player"))
    // The seed only picks parts of the drawing and is never part of the markup.
    jammer.innerHTML = jammerSvg(seed || "player", mood)
    // jammer_picture_controller.js makes the 3D picture once the typing pauses.
    jammer.parentElement.dataset.seed = seed || "player"
    this.stageTarget.classList.remove("is-landing")
    void this.stageTarget.offsetWidth
    this.stageTarget.classList.add("is-landing")
  }
}
