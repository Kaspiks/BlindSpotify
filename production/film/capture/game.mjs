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
