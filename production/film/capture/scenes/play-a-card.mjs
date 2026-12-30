// Leo is guessing. Maya plays Drum break right on the drop, and there is no beat. Fifteen seconds later it is back.
// The playlist's song is cut so that its drop falls at 4.4 s of film.
import { openRoom, joinAs, box } from "../game.mjs"

export default {
  name: "play-a-card",
  seconds: 13,
  screens: {
    tv: { width: 1920, height: 1080 },
    maya: { width: 390, height: 844, density: 2.5, phone: true },
    leo: { width: 390, height: 844, density: 1, phone: true, film: false }
  },
  async setup({ pages, until }) {
    const code = await openRoom(pages.tv, { playlist: "Party mix", until })
    // Whoever joins first guesses first.
    await joinAs(pages.leo, code, "Leo", until)
    await joinAs(pages.maya, code, "Maya", until)
    await until(pages.tv, () => document.body.innerText.includes("Maya") && document.body.innerText.includes("Leo"), "both players on the TV")
    await pages.tv.getByRole("button", { name: /start the game/i }).click()
    await until(pages.tv, () => document.querySelector(".tv")?.dataset.phase === "guessing" && document.querySelector(".tv-shout")?.dataset.gone !== undefined, "the song")
    await until(pages.maya, () => document.querySelectorAll(".play-card.is-ready").length > 0, "Maya's cards")
  },
  async script({ pages, run, skip, cue, wait }) {
    cue("song")
    await run(3.5)
    const card = await box(pages.maya, '[data-card="drum_break"]')
    const x = card.x + card.width / 2, y = card.y + card.height / 2
    const { mouse } = pages.maya
    cue("grab")
    await mouse.move(x, y)
    await mouse.down()
    await run(0.15)
    const frames = 26, up = 190
    for (let i = 1; i <= frames; i += 1) {
      const t = i / frames, eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
      await mouse.move(x + Math.sin(t * Math.PI) * 10, y - up * eased)
      await run(1 / 60)
    }
    await run(0.3)
    await mouse.up()
    cue("play")
    // The message to the TV travels in real time; the TV shows it with its next step.
    await wait(800)
    await run(1 / 60)
    cue("drums-out")
    await run(5.6)
    await skip(8.4)
    cue("later")
    await run(3)
  }
}
