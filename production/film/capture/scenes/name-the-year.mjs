// Maya turns the dial to a year.
import { startGame } from "../game.mjs"
export default {
  name: "name-the-year", seconds: 3.2,
  screens: {
    tv: { width: 1920, height: 1080 },
    maya: { width: 390, height: 844, density: 2.5, phone: true },
    leo: { width: 390, height: 844, density: 1, phone: true, film: false }
  },
  async setup(g) {
    await startGame(g, { playlist: "Years", names: ["Maya", "Leo"], mode: "Name the year" })
    await g.until(g.pages.maya, () => document.querySelector(".year-ruler"), "the dial")
  },
  async script({ pages, run, cue, wait }) {
    await run(0.3)
    cue("dial")
    // The ruler scrolls by itself in real time, so it is turned a little for every picture.
    await pages.maya.evaluate(() => document.querySelector(".year-ruler").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })))
    for (let i = 1; i <= 75; i += 1) {
      const t = i / 75, e = 1 - (1 - t) ** 3
      await pages.maya.evaluate((left) => { const r = document.querySelector(".year-ruler"); r.style.scrollSnapType = "none"; r.scrollLeft = left }, (1990 - 1900 + 27 * e) * 16)
      await run(1 / 60)
    }
    await wait(500)
    await run(3.2)
  }
}
