import { Controller } from "@hotwired/stimulus"

// Listening time only applies to playlists that hold whole songs. Links to another form take the chosen time along.
export default class extends Controller {
  static targets = ["playlist", "options", "link"]

  connect() {
    if (this.hasPlaylistTarget) this.update()
    // The browser may bring back an earlier choice without a change event.
    const chosen = this.element.querySelector("input[type=radio]:checked")
    if (chosen) this.carry({ target: chosen })
  }

  update() {
    const enabled = this.playlistTarget.selectedOptions[0]?.dataset.fullSong === "true"
    this.optionsTarget.hidden = !enabled
    this.optionsTarget.disabled = !enabled
  }

  carry({ target }) {
    for (const link of this.linkTargets) {
      const url = new URL(link.href)
      url.searchParams.set("listen_seconds", target.value)
      link.href = url
    }
  }
}
