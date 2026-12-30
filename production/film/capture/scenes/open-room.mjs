// The host picks a playlist and opens the room, on a laptop.
import { signIn, box, middle, glide, tidy } from "../game.mjs"
export default {
  name: "open-room", seconds: 6,
  screens: { laptop: { width: 1280, height: 800 } },
  async setup({ pages, until, wait }) {
    await signIn(pages.laptop)
    await pages.laptop.goto("/rooms/new")
    await pages.laptop.locator("select").first().selectOption("")
    await until(pages.laptop, () => document.fonts.status === "loaded" && document.querySelector(".go-tv"), "the form")
    await tidy(pages.laptop)
    // The stage behind the form takes a while to be drawn without a graphics card.
    await wait(20000)
  },
  async script({ pages, run, cue }) {
    const p = pages.laptop
    // The screenshots hold no pointer, so the page draws one.
    await p.evaluate(() => {
      const c = document.createElement("div")
      c.innerHTML = '<svg width="34" height="44" viewBox="0 0 17 22"><path d="M1 1v17l4.5-4 3 7 3-1.3-3-6.7H15z" fill="#edf2ee" stroke="#0e2226" stroke-width="1.6" stroke-linejoin="round"/></svg>'
      c.style.cssText = "position:fixed;left:0;top:0;z-index:9999;pointer-events:none"
      document.body.append(c)
      addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)` }, true)
    })
    const select = middle(await box(p, "select"))
    const start = { x: 900, y: 700 }
    await p.mouse.move(start.x, start.y)
    await run(0.5)
    await glide(p, start, select, 0.8, run)
    await run(0.15)
    cue("pick")
    const value = await p.locator("select option", { hasText: "Friday night" }).first().getAttribute("value")
    await p.locator("select").first().selectOption(value)
    await run(0.9)
    const go = middle(await box(p, ".go-tv"))
    await glide(p, select, go, 0.9, run)
    await run(0.25)
    cue("open")
    await p.mouse.down()
    await run(6)
  }
}
