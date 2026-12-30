// "Play alone": the first song of a playlist, on a phone. Needs FILM_PLAYLIST, see import.mjs.
import { signIn } from "../game.mjs"
export default {
  name: "alone", seconds: 5,
  screens: { phone: { width: 390, height: 844, phone: true, density: 2.5 } },
  async setup({ pages, wait }) {
    const p = pages.phone
    await signIn(p, "leo@example.com")
    await p.goto(`/playlists/${process.env.FILM_PLAYLIST}`)
    await p.locator(".record-play button[type=submit]").click()
    await p.waitForURL(/\/games\/\d+/)
    await wait(4000)
  },
  async script({ run, cue }) { await run(0.5); await cue("game"); await run(5) }
}
