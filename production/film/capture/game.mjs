// The steps every scene needs, done the way a person would.
export async function signIn(page, email = "host@example.com", password = "password123") {
  await page.goto("/users/sign_in")
  await page.locator('input[type="email"]').fill(email)
  await page.locator('input[type="password"]').fill(password)
  await page.locator('form:has(input[type="password"]) [type="submit"]').first().click()
  await page.waitForURL((url) => !url.pathname.includes("sign_in"))
}

/** Signs in, opens a room for that playlist on the TV and answers with its code. */
export async function openRoom(page, { playlist, until }) {
  await signIn(page)
  await page.goto("/rooms/new")
  const select = page.locator("select").first()
  const value = await select.locator("option", { hasText: playlist }).first().getAttribute("value")
  await select.selectOption(value)
  await page.locator('input[name$="[listen_seconds]"][value="0"]').check({ force: true })
  await page.locator('[name="tv"]').first().click()
  await page.waitForURL(/\/r\/\w{6}\/tv/)
  await until(page, () => document.querySelector(".tv")?.dataset.players === "3d", "the 3D stage")
  return page.url().match(/\/r\/(\w{6})\//)[1]
}

export async function joinAs(page, code, name, until) {
  await page.goto(`/r/${code}/join`)
  await page.locator('input[name$="[name]"]').fill(name)
  await page.locator('form [type="submit"]').first().click()
  await page.waitForURL(new RegExp(`/r/${code}$`))
  await until(page, () => document.querySelector("#live-room-root")?.childElementCount > 0, `${name}'s phone`)
}

export const box = (page, selector) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }, selector)

/** Types like a person: one letter at a time, about eight a second. `run` lets the film go on between letters. */
export async function typeInto(page, selector, text, run, every = 0.12) {
  await page.locator(selector).first().focus()
  for (const letter of text) { await page.keyboard.type(letter); await run(every) }
}

/** Slides the finger or mouse from one point to another in that many seconds of film. */
export async function glide(page, from, to, seconds, run, step = 1 / 60) {
  const n = Math.max(1, Math.round(seconds / step))
  for (let i = 1; i <= n; i += 1) {
    const t = i / n, e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
    await page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e)
    await run(step)
  }
}
export const middle = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })

const text = (words) => words.every((w) => document.body.innerText.toLowerCase().includes(w.toLowerCase()))
export const shows = (until, page, ...words) => until(page, text, words.join(", "), words)

/** A room with players in it, up to the moment the song plays. The first name guesses first. */
export async function startGame({ pages, until }, { playlist, names, mode }) {
  const code = await openRoom(pages.tv, { playlist, until })
  for (const name of names) await joinAs(pages[name.toLowerCase()], code, name, until)
  await shows(until, pages.tv, ...names)
  if (mode) {
    await pages.tv.locator(".tv-modes-line").first().getByRole("button", { name: mode }).click()
    await until(pages.tv, (m) => [...document.querySelectorAll(".tv-pick")].some((b) => b.textContent.includes(m) && b.getAttribute("aria-pressed") === "true"), mode, mode)
  }
  await pages.tv.getByRole("button", { name: /start the game/i }).click()
  await until(pages.tv, () => document.querySelector(".tv")?.dataset.phase === "guessing" && document.querySelector(".tv-shout")?.dataset.gone !== undefined, "the song", null, 90)
}

/** Shows what a guest would see: the real address instead of this computer's, and a playlist with more songs than the ones that are played. */
export const tidy = (page) => page.evaluate(() => {
  const fix = () => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      // A warning that only so small a playlist gets.
      if (/^Only \d+ songs? ha(s|ve) a year/.test(n.parentElement.textContent.trim())) { n.parentElement.style.display = "none"; continue }
      const to = n.data.replace(/localhost:\d+/g, "blindjam.com").replace(/\b[12] songs?\b/g, "24 songs").replace("Friday night 2", "Friday night")
      if (to !== n.data) n.data = to
    }
  }
  fix()
  new MutationObserver(fix).observe(document.body, { childList: true, subtree: true, characterData: true })
})
