// The song plays behind the shut blind. Nothing else happens: the slats, the clock and Leo do the acting.
import { startGame } from "../game.mjs"
const phone = { width: 390, height: 844, density: 1, phone: true, film: false }
export default {
  name: "idea", seconds: 12.5,
  screens: { tv: { width: 1920, height: 1080 }, leo: phone, maya: phone },
  setup: (g) => startGame(g, { playlist: "Friday night", names: ["Leo", "Maya"] }),
  async script({ run, cue }) { cue("song"); await run(12.5) }
}
