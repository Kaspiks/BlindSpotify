// Leo guesses wrong, Maya steals, the blind opens, Maya wins. One take.
import { startGame, typeInto, box, middle } from "../game.mjs"
export default {
  name: "round", seconds: 26,
  screens: {
    tv: { width: 1920, height: 1080 },
    leo: { width: 390, height: 844, density: 2.5, phone: true },
    maya: { width: 390, height: 844, density: 2.5, phone: true }
  },
  setup: (g) => startGame(g, { playlist: "Friday night", names: ["Leo", "Maya"] }),
  async script({ pages, run, cue, wait, until }) {
    const { tv, leo, maya } = pages
    // Messages between the screens travel in real time.
    const send = async (name) => { await wait(800); await run(1 / 60); await wait(500); await run(1 / 60); cue(name) }
    await run(1)
    cue("type")
    await typeInto(leo, ".guess-form .field-input", "Mozart", run, 0.28)
    await run(4.2)
    await leo.locator(".guess-form-send").click()
    await send("wrong")
    await run(2.6)
    const key = middle(await box(maya, ".steal-target"))
    await maya.touchscreen.tap(key.x, key.y)
    await send("steal")
    await run(0.8)
    await until(maya, () => document.querySelector(".guess-form"), "Maya's form")
    await typeInto(maya, ".guess-form .field-input", "Invincible Pop Smoke", run, 0.06)
    await run(0.35)
    await maya.locator(".guess-form-send").click()
    await send("right")
    await run(6)
    await tv.getByRole("button", { name: "End game" }).click()
    await send("win")
    await run(26)
  }
}
