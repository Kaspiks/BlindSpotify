// One take: Maya has won. Play again, a look at the two other games, and the next song starts.
// Its playlist holds two songs. The one Maya steals must come first; when it does not, the take stops and is started again.
import { startGame, tidy, typeInto, box, middle } from "../game.mjs"
const phone = { width: 390, height: 844, density: 1, phone: true, film: false }
export default {
  name: "next-game", seconds: 14.5,
  screens: { tv: { width: 1920, height: 1080 }, maya: phone, leo: phone },
  async setup(g) {
    const { tv, maya, leo } = g.pages
    await startGame(g, { playlist: "Friday night 2", names: ["Leo", "Maya"] })
    await typeInto(leo, ".guess-form .field-input", "Mozart", () => g.wait(20))
    await leo.locator(".guess-form-send").click()
    await g.until(maya, () => document.querySelector(".steal-target"), "the steal")
    await g.wait(1500)
    const key = middle(await box(maya, ".steal-target"))
    await maya.touchscreen.tap(key.x, key.y)
    await g.until(maya, () => document.querySelector(".guess-form"), "Maya's form")
    await typeInto(maya, ".guess-form .field-input", "Borderline Ely Oaks", () => g.wait(20))
    await maya.locator(".guess-form-send").click()
    await g.until(tv, () => /Maya stole/i.test(document.body.innerText.replace(/\s+/g, " ")), "the right song first", null, 20)
    await tidy(tv)
  },
  async script({ pages, run, cue, wait, until }) {
    const { tv } = pages
    let at = 0
    const go = async (seconds) => { await run(seconds); at += Math.max(1, Math.round(seconds * 60)) / 60 }
    const till = async (second) => { if (second > at) await go(second - at) }
    const press = async (name, scope = tv) => { await scope.getByRole("button", { name }).first().click(); await wait(300); await go(1 / 60) }
    await press("End game")
    cue("win")
    await till(2.4)
    await press("Play again")
    cue("lobby")
    await go(0.4)
    await until(tv, () => document.querySelector(".tv-modes-line"), "the lobby")
    const modes = tv.locator(".tv-modes-line").first()
    await till(4.2)
    await press("Timeline", modes)
    cue("timeline")
    await till(5.5)
    await press("Name the year", modes)
    cue("year")
    await till(7)
    await press("Name it", modes)
    await till(7.4)
    await press(/start the game/i)
    cue("start")
    for (let i = 0; i < 60 && (await tv.evaluate(() => document.querySelector(".tv")?.dataset.phase)) !== "guessing"; i += 1) { await wait(400); if (i > 1) await go(1 / 60) }
    cue("song")
    await run(14.5)
  }
}
