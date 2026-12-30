// Maya drags the hidden song to its place in time.
import { startGame, box, middle, glide } from "../game.mjs"
export default {
  name: "timeline", seconds: 3.2,
  screens: {
    tv: { width: 1920, height: 1080 },
    maya: { width: 390, height: 844, density: 2.5, phone: true },
    leo: { width: 390, height: 844, density: 1, phone: true, film: false }
  },
  async setup(g) {
    await startGame(g, { playlist: "Years", names: ["Maya", "Leo"], mode: "Timeline" })
    await g.until(g.pages.maya, () => document.querySelector(".row-held"), "the card")
  },
  async script({ pages, run, cue, wait }) {
    await run(0.4)
    const held = middle(await box(pages.maya, ".row-held"))
    await pages.maya.mouse.move(held.x, held.y)
    await pages.maya.mouse.down()
    cue("drag")
    await glide(pages.maya, held, { x: held.x - 130, y: held.y - 6 }, 1, run)
    await pages.maya.mouse.up()
    await wait(600)
    await run(3.2)
  }
}
