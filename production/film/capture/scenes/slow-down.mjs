// Leo is guessing again. Maya slows the whole song down: the slats crawl with it.
import { startGame, middle, box } from "../game.mjs"
export default {
  name: "slow-down", seconds: 7,
  screens: {
    tv: { width: 1920, height: 1080 },
    maya: { width: 390, height: 844, density: 1, phone: true, film: false },
    leo: { width: 390, height: 844, density: 1, phone: true, film: false }
  },
  setup: (g) => startGame(g, { playlist: "Road trip", names: ["Leo", "Maya"] }),
  async script({ pages, run, cue, wait, until }) {
    const { maya } = pages
    cue("song")
    await maya.getByRole("button", { name: "Effects" }).click()
    await run(0.2)
    await until(maya, () => document.querySelector('[data-card="slow_down"]'), "the slow card")
    const card = middle(await box(maya, '[data-card="slow_down"]'))
    await maya.touchscreen.tap(card.x, card.y)
    await run(1)
    await maya.getByRole("button", { name: /Play this card/ }).click()
    await wait(800)
    await run(1 / 60)
    cue("slow")
    await run(5.7)
  }
}
