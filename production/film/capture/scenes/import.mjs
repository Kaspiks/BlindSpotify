// A playlist comes in and gets its missing years, in one take on a laptop and a phone. Needs `FILM_PLAYLIST`, the number of a playlist of leo@example.com
// with 24 made-up songs. Its state is changed in the local database, because no songs are fetched while recording.
import { execFileSync } from "node:child_process"
import { signIn } from "../game.mjs"
import { hands } from "../hand.mjs"

const id = Number(process.env.FILM_PLAYLIST)
const sql = (q) => execFileSync("psql", ["-qh", "localhost", "-U", process.env.DATABASE_USERNAME, process.env.FILM_DATABASE, "-c", q], { env: { ...process.env, PGPASSWORD: process.env.DATABASE_PASSWORD } })
const YEARS = { "Three Missed Calls": 2014, "Pool Noodle": 2022, Balcony: 2018 }
const state = (status) => sql(`UPDATE playlists SET import_status = '${status}', updated_at = now() WHERE id = ${id}`)
/** Seconds of the scene, from the film's plan: the voice says it then. */
const T = { list: 1.6, link: 5.0, genre: 6.0, import: 7.6, done: 16.6, years: 23.6, type: 26.3, wrong: 27.6, copy: 30.9, answer: 32.6, fill: 33.8, save: 35.2 }
let songs = 0, waiting = false

const clean = (page) => page.evaluate(([id, waiting]) => {
  // Only what a new player would have: no other test playlists, and no songs before they have come.
  if (location.pathname === "/playlists") document.querySelectorAll('a[href^="/playlists/"]').forEach((a) => { if (/Importing|Kitchen party/.test(a.textContent)) (a.closest("li") ?? a).remove() })
  const s = document.createElement("style")
  s.textContent = "[data-film-down]{translate:0 3px;filter:brightness(.86)} html{scroll-behavior:auto!important;scrollbar-width:none} ::-webkit-scrollbar{display:none}"
  document.head.append(s)
  document.querySelectorAll("form [placeholder^=http]").forEach((i) => { i.placeholder = "" })
  if (waiting && location.pathname === `/playlists/${id}`) {
    document.querySelector(".record-facts").textContent = "Pop"
    document.querySelector(`#playlist_${id}_tracks`).style.display = "none"
  }
}, [id, waiting])

export default {
  name: "import", seconds: 38,
  screens: { laptop: { width: 1280, height: 800, density: 1.5 }, phone: { width: 390, height: 844, phone: true, density: 2.5 } },
  async setup({ pages }) {
    sql(`UPDATE tracks SET release_year = NULL WHERE playlist_id = ${id} AND title IN (${Object.keys(YEARS).map((t) => `'${t}'`).join(",")})`)
    state("completed")
    for (const p of Object.values(pages)) {
      await signIn(p, "leo@example.com")
      await p.route("**/status.json", (r) => r.fulfill({ json: { status: "importing", tracks_count: 24, imported_tracks_count: songs, progress: (songs / 24) * 100, stalled: false } }))
    }
    await pages.laptop.setViewportSize({ width: 1280, height: 800 })
  },
  async script({ pages, run, cue }) {
    const h = hands({ pages, run, clean })
    const mark = (name) => cue(name)
    await h.open("/playlists")
    await h.press('a[href="/playlists/new"]', T.list); await mark("open")
    await h.open("/playlists/new")
    await h.press('main form input[type=text], main form input[type=url]', T.link); await mark("paste")
    await h.each((p) => p.locator('main form input[type=text], main form input[type=url]').first().fill("https://www.deezer.com/playlist/4676818664"))
    await h.press("main form select", T.genre); await mark("genre")
    await h.each(async (p) => p.locator("main form select").first().selectOption(await p.locator("main form select option", { hasText: "Pop" }).first().getAttribute("value")))
    await h.scroll('form [type="submit"]', 0.5, [0.6, 0.7])
    await h.press('form [type="submit"]:not(.sr-only)', T.import); await mark("import")
    waiting = true; state("importing")
    await h.open(`/playlists/${id}`)
    await h.until(8.2)
    await h.scroll(".work", 0.7, [0.6, 0.55])
    for (const [at, n] of [[9, 3], [10.4, 7], [11.8, 11], [13.2, 16], [14.6, 21], [15.6, 24]]) { await h.until(at); songs = n }
    await h.until(T.done)
    waiting = false; state("completed")
    const place = await Promise.all(Object.values(pages).map((p) => p.evaluate(() => scrollY)))
    await h.open(`/playlists/${id}`); await mark("done")
    await Promise.all(Object.values(pages).map((p, i) => p.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), place[i])))
    await h.until(17.6)
    await h.scroll(".years-notice", 0.8, [0.4, 0.4])
    await h.press(".years-notice .btn", T.years); await mark("years")
    await h.open(`/playlists/${id}/years/edit`)
    await h.until(T.years + 0.4)
    await h.scroll(".years-part .year-input", 0.9, [0.35, 0.35])
    await h.press(".years-part .year-input", T.type); await mark("type")
    const field = (p) => p.locator(".years-part .year-input").first()
    await h.each((p) => field(p).focus())
    const type = async (words, every, name) => { for (const c of words) { await h.each((p) => p.keyboard.press(c)); await mark(name); await run(every); step += every } }
    let step = 0
    const from = h.now()
    await type("199", 0.18, "key")
    await run(Math.max(0.02, T.wrong - from - step)); step = T.wrong - from
    await type("p", 0.7, "potato")
    await type(["Backspace", "Backspace", "Backspace", "Backspace"], 0.07, "key")
    await type("2014", 0.13, "key")
    await h.each((p) => field(p).blur())
    h.skip(step)
    await h.scroll(".years-ai .btn", 0.7, [0.45, 0.4])
    await h.press(".years-ai .btn", T.copy); await mark("copy")
    await h.each((p) => p.evaluate(() => { document.querySelector(".years-ai [data-clipboard-target=label]").textContent = "Copied!" }))
    await h.scroll("#answer", 0.5, [0.5, 0.45])
    await h.press("#answer", T.answer); await mark("answer")
    const answer = await pages.laptop.evaluate((years) => {
      const text = document.querySelector(".years-ai [data-clipboard-target=source]").textContent
      return JSON.stringify(JSON.parse(text.slice(text.indexOf("["))).map((r) => ({ ...r, year: years[r.song] ?? r.year })), null, 2)
    }, YEARS)
    await h.each((p) => p.locator("#answer").fill(answer))
    await h.press('[name="fill"]', T.fill); await mark("fill")
    await h.still((p) => p.evaluate(() => document.querySelector('[name="fill"]').click()), () => document.querySelector(".years-form .notice[role=status]"))
    await h.each((p) => p.evaluate(() => { const y = scrollY + document.querySelector(".years-form .notice").getBoundingClientRect().y - 110; window.scrollTo({ top: y, behavior: "instant" }) }))
    await h.press(".form-bar .btn", T.save); await mark("save")
    // Saved by hand, so that the next page can be opened with the film standing still.
    await pages.laptop.evaluate(async () => { const f = document.querySelector(".years-form"); await fetch(f.action, { method: "POST", body: new FormData(f), redirect: "manual" }) })
    await pages.phone.context().addCookies(await pages.laptop.context().cookies())
    await h.open(`/playlists/${id}`)
    await mark("saved")
    await h.until(38)
  }
}
