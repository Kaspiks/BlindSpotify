// One take: Leo and Maya join, Leo starts the game, guesses wrong, Maya steals and the blind opens.
import { openRoom, shows, tidy, typeInto, box, middle } from "../game.mjs"
const freeze = (p) => p.evaluate(() => window.__film.freeze())
export default {
  name: "first-game", seconds: 26.5,
  screens: {
    tv: { width: 1920, height: 1080 },
    leo: { width: 390, height: 844, density: 2.5, phone: true },
    maya: { width: 390, height: 844, density: 2.5, phone: true }
  },
  async setup({ pages, until }) {
    const code = await openRoom(pages.tv, { playlist: "Friday night", until })
    for (const name of ["leo", "maya"]) await pages[name].goto(`/r/${code}/join`)
    await pages.maya.locator('input[name$="[name]"]').fill("Maya")
    await shows(until, pages.tv, code)
    await tidy(pages.tv)
  },
  async script({ pages, run, cue, wait, until }) {
    const { tv, leo, maya } = pages
    let at = 0
    const go = async (seconds) => { await run(seconds); at += Math.max(1, Math.round(seconds * 60)) / 60 }
    const till = async (second) => { if (second > at) await go(second - at) }
    // Messages between the screens travel in real time.
    const send = async (name) => { await wait(800); await go(1 / 60); await wait(500); await go(1 / 60); cue(name) }
    const enter = async (name, p) => {
      await Promise.all([p.waitForURL(/\/r\/\w{6}$/), p.locator('form [type="submit"]').first().click()])
      await until(p, () => document.querySelector("#live-room-root")?.childElementCount > 0, `${name}'s phone`)
      await wait(900)
      await freeze(p)
      await go(1 / 60)
      cue(name)
    }
    await go(1.2)
    cue("type")
    await typeInto(leo, 'input[name$="[name]"]', "Leo", go, 0.2)
    await go(0.3)
    await enter("leo", leo)
    await till(3.5)
    await enter("maya", maya)
    await till(5.4)
    await leo.getByRole("button", { name: /start game/i }).click()
    cue("start")
    // The song loads in real time, while the stage says whose turn it is.
    for (let i = 0; i < 60 && (await tv.evaluate(() => document.querySelector(".tv")?.dataset.phase)) !== "guessing"; i += 1) { await wait(400); if (i > 1) await go(1 / 60) }
    cue("song")
    await till(8.2)
    await until(leo, () => document.querySelector(".guess-form .field-input"), "Leo's form")
    await typeInto(leo, ".guess-form .field-input", "Mozart", go, 0.28)
    await till(15.35)
    await leo.locator(".guess-form-send").click()
    await send("wrong")
    await go(2.6)
    const key = middle(await box(maya, ".steal-target"))
    await maya.touchscreen.tap(key.x, key.y)
    await send("steal")
    await go(0.8)
    await until(maya, () => document.querySelector(".guess-form"), "Maya's form")
    await typeInto(maya, ".guess-form .field-input", "Borderline Ely Oaks", go, 0.06)
    await go(0.35)
    await maya.locator(".guess-form-send").click()
    await send("right")
    await run(26.5)
  }
}
