// Another song, another shut blind, for the last joke.
import { startGame } from "../game.mjs"
const phone = { width: 390, height: 844, density: 1, phone: true, film: false }
export default {
  name: "last", seconds: 6.5,
  screens: { tv: { width: 1920, height: 1080 }, maya: phone, leo: phone },
  setup: (g) => startGame(g, { playlist: "Rap night", names: ["Maya", "Leo"] }),
  async script({ run, cue }) { cue("song"); await run(6.5) }
}
