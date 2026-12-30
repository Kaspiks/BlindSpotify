// Leo types his name and drops onto the TV; Maya follows.
import { openRoom, shows, tidy, typeInto } from "../game.mjs"
const freeze = (p) => p.evaluate(() => window.__film.freeze())
export default {
  name: "join", seconds: 6.5,
  screens: {
    tv: { width: 1920, height: 1080 },
    leo: { width: 390, height: 844, density: 2.5, phone: true },
    maya: { width: 390, height: 844, density: 1, phone: true, film: false }
  },
  async setup({ pages, until }) {
    const code = await openRoom(pages.tv, { playlist: "Friday night", until })
    for (const name of ["leo", "maya"]) await pages[name].goto(`/r/${code}/join`)
    await pages.maya.locator('input[name$="[name]"]').fill("Maya")
    await shows(until, pages.tv, code)
    await tidy(pages.tv)
  },
  async script({ pages, run, cue, wait, until }) {
    const enter = async (name, p) => {
      await Promise.all([p.waitForURL(/\/r\/\w{6}$/), p.locator('form [type="submit"]').first().click()])
      await until(p, () => document.querySelector("#live-room-root")?.childElementCount > 0, `${name}'s phone`)
      await wait(900)
      await freeze(p)
      await run(1 / 60)
      cue(name)
    }
    await run(1.2)
    cue("type")
    await typeInto(pages.leo, 'input[name$="[name]"]', "Leo", run, 0.2)
    await run(0.3)
    await enter("leo", pages.leo)
    await run(1.4)
    await enter("maya", pages.maya)
    await run(6.5)
  }
}
