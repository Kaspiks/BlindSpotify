// What a phone shows after scanning the back of a card. Needs FILM_TOKEN, the token of a song.
import { signIn } from "../game.mjs"
import { hands } from "../hand.mjs"
const clean = (p) => p.addStyleTag({ content: "[data-film-down]{translate:0 3px;filter:brightness(.86)} html{scrollbar-width:none}" })
export default {
  name: "song-card", seconds: 6,
  screens: { phone: { width: 390, height: 844, phone: true, density: 2.5 } },
  async setup({ pages }) { await signIn(pages.phone, "leo@example.com"); await pages.phone.route("**/*.mp3*", (r) => r.abort()) },
  async script({ pages, run, cue }) {
    const h = hands({ pages, run, clean })
    await h.open(`/q/${process.env.FILM_TOKEN}`)
    await h.press(".round-listen", 1); await cue("listen")
    // The made-up song has no sound to load, so the bar is moved by hand.
    await pages.phone.evaluate(() => {
      const part = (n) => document.querySelector(`[data-audio-player-target="${n}"]`)
      part("playIcon").classList.add("hidden"); part("pauseIcon").classList.remove("hidden")
      let at = 0
      setInterval(() => { at += 0.05; part("progress").style.width = `${(at / 30) * 100}%`; part("currentTime").textContent = `0:0${Math.floor(at)}` }, 50)
    })
    await h.until(6); await cue("end")
  }
}
