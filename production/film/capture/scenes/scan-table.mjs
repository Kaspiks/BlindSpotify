// "Scan cards on the table": the camera sees FILM_PHOTO, and the real reader finds the songs. Needs FILM_TOKEN and OpenCV for the server.
import { readFile } from "node:fs/promises"
import { signIn } from "../game.mjs"
import { hands } from "../hand.mjs"
const clean = (p) => p.addStyleTag({ content: "[data-film-down]{translate:0 3px;filter:brightness(.86)} html{scroll-behavior:auto!important;scrollbar-width:none}" })
export default {
  name: "scan-table", seconds: 8,
  screens: { phone: { width: 390, height: 844, phone: true, density: 2.5 } },
  async setup({ pages }) { await signIn(pages.phone, "leo@example.com") },
  async script({ pages, run, cue }) {
    const p = pages.phone, h = hands({ pages, run, clean })
    const photo = `data:image/png;base64,${(await readFile(process.env.FILM_PHOTO)).toString("base64")}`
    await h.open(`/q/${process.env.FILM_TOKEN}`)
    await p.evaluate(async (photo) => {
      const v = document.querySelector(".scan-view video"), still = new Image()
      still.src = photo; await still.decode()
      const c = document.createElement("canvas"); c.width = still.width; c.height = still.height; c.getContext("2d").drawImage(still, 0, 0)
      navigator.mediaDevices.getUserMedia = async () => c.captureStream(1)
      document.querySelector('[data-action*="deck-scan#openPanel"]').click()
      v.poster = photo; v.style.objectFit = "cover"
      document.querySelector("#deck-scan-panel").scrollIntoView({ block: "start", behavior: "instant" })
    }, photo)
    await cue("camera")
    await h.press('[data-deck-scan-target="captureBtn"]', 3); await cue("photo")
    await p.locator('[data-deck-scan-target="fileInput"]').setInputFiles(process.env.FILM_PHOTO)
    await h.until(3.7)
    await h.still(async () => {}, () => !document.querySelector("#deck-scan-result").classList.contains("hidden") || !document.querySelector("[data-deck-scan-target=error]").classList.contains("hidden"))
    await cue("found")
    await h.scroll("#deck-scan-result", 0.8, 0.5)
    await h.until(8); await cue("end")
  }
}
