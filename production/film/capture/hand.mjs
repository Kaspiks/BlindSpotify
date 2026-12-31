// One script for a laptop and a phone at the same time: the laptop shows a mouse pointer, the phone the spot a finger touches.
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

export const draw = ([x, y, touch]) => {
  let c = document.querySelector("#film-hand")
  if (!c) {
    c = document.createElement("div")
    c.id = "film-hand"
    c.innerHTML = touch ? "" : '<svg width="34" height="44" viewBox="0 0 17 22"><path d="M1 1v17l4.5-4 3 7 3-1.3-3-6.7H15z" fill="#edf2ee" stroke="#0e2226" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    c.style.cssText = "position:fixed;left:0;top:0;z-index:99999;pointer-events:none" + (touch ? ";width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:#edf2eecc;box-shadow:0 0 0 3px #0e2226;opacity:0" : ";transform-origin:1px 1px")
    document.body.append(c)
  }
  // Not `transform`: the press sets `scale`, which would shrink the way to the place too, and the hand would jump.
  c.style.translate = `${x}px ${y}px`
}

/** `at` answers with the second of the scene; `run` records on. Every wait is given as the second at which something happens, so the voice can be followed. */
export function hands({ pages, run, clean }) {
  const all = Object.values(pages).map((page) => ({ page, touch: page.viewportSize().width < 600, x: 0, y: 0 }))
  for (const h of all) { h.x = h.page.viewportSize().width * 0.72; h.y = h.page.viewportSize().height * 0.8 }
  let now = 0
  const step = 1 / 60
  const go = async (seconds) => { await run(seconds); now += Math.max(1, Math.round(seconds / step)) * step }
  const show = (h) => h.page.evaluate(draw, [h.x, h.y, h.touch])
  const each = (f) => Promise.all(all.map(f))
  const api = {
    now: () => now,
    skip: (seconds) => { now += seconds },
    each: (f) => each((h) => f(h.page, h.touch)),
    until: async (second) => { if (second > now + step / 2) await go(second - now) },
    /** Opens a page without recording that it loads. The hand stays where it is. */
    async open(url) {
      await each(async (h) => {
        await h.page.goto(url)
        await h.page.waitForFunction(() => document.fonts.status === "loaded").catch(() => {})
        await new Promise((r) => setTimeout(r, 900))
        await clean(h.page, h.touch)
        await h.page.evaluate(() => window.__film.freeze())
        await show(h)
      })
    },
    /** Does something in the page and waits for its result while the film stands still. */
    async still(act, ready) {
      await each(async (h) => {
        await act(h.page, h.touch)
        for (let i = 0; i < 200; i += 1) {
          await h.page.evaluate(() => window.__film.step(1)).catch(() => {})
          if (await h.page.evaluate(ready).catch(() => false)) break
          if (i === 199) throw new Error("The page never answered")
          await new Promise((r) => setTimeout(r, 60))
        }
        await clean(h.page, h.touch)
        await show(h)
      })
    },
    /** Scrolls until the middle of the element is at that part of the screen's height. */
    async scroll(selector, seconds = 0.7, part = 0.45) {
      const ways = await each((h) => h.page.evaluate(([s, part]) => {
        const r = document.querySelector(s).getBoundingClientRect(), from = scrollY
        const to = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, from + r.y + r.height / 2 - innerHeight * part))
        return [from, to]
      }, [selector, typeof part === "number" ? part : part[h.touch ? 1 : 0]]))
      const n = Math.round(seconds / step)
      for (let i = 1; i <= n; i += 1) {
        await each((h, k) => h.page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), ways[k][0] + (ways[k][1] - ways[k][0]) * ease(i / n)))
        await go(step)
      }
    },
    /** Moves to the element, so that it is pressed at that second. */
    async press(selector, second, { travel = 0.6, hold = 0.12 } = {}) {
      await api.until(second - travel - 0.08)
      const to = await each((h) => h.page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + Math.min(r.width * 0.6, r.width - 14), r.y + r.height * 0.62] }, selector))
      const from = all.map((h) => [h.x, h.y]), n = Math.max(1, Math.round((second - 0.08 - now) / step))
      for (let i = 1; i <= n; i += 1) {
        await each(async (h, k) => {
          h.x = from[k][0] + (to[k][0] - from[k][0]) * ease(i / n); h.y = from[k][1] + (to[k][1] - from[k][1]) * ease(i / n)
          if (!h.touch) await h.page.mouse.move(h.x, h.y)
          await show(h)
          if (h.touch) await h.page.evaluate((o) => { document.querySelector("#film-hand").style.opacity = o }, Math.max(0, (i / n - 0.6) / 0.4))
        })
        await go(step)
      }
      await each((h) => h.page.evaluate(([s, touch]) => {
        const c = document.querySelector("#film-hand")
        c.style.scale = touch ? "0.7" : "0.86"
        document.querySelector(s).setAttribute("data-film-down", "")
      }, [selector, h.touch]))
      await go(0.08 + hold)
      await each((h) => h.page.evaluate(([s, touch]) => { const c = document.querySelector("#film-hand"); c.style.scale = "1"; if (touch) c.style.opacity = 0; document.querySelector(s)?.removeAttribute("data-film-down") }, [selector, h.touch]))
    }
  }
  return api
}
