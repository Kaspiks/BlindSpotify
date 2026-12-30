#!/usr/bin/env node
// Records a scene of the real game, one picture at a time.
//   node production/film/capture/record.mjs <scene.mjs> --out <folder> [--fps 60] [--scale 1] [--check] [--rehearse]
// --rehearse plays the scene through without filming and keeps one picture per cue.
// A scene exports { name, screens, setup, script, seconds }; a screen with `film: false` plays along unseen; see scenes/play-a-card.mjs. Only for a local game with made-up players.
import { spawn } from "node:child_process"
import { mkdir, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

const { chromium } = createRequire(import.meta.url)("playwright")
const here = path.dirname(fileURLToPath(import.meta.url))
const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string", default: "production/film/.captures" }, fps: { type: "string", default: "60" },
    scale: { type: "string", default: "1" }, base: { type: "string", default: "http://localhost:3024" }, check: { type: "boolean", default: false }, rehearse: { type: "boolean", default: false }
  }
})
if (!positionals[0]) throw new Error("Which scene? node record.mjs scenes/play-a-card.mjs")
const base = new URL(o.base)
if (!["localhost", "127.0.0.1"].includes(base.hostname)) throw new Error("Only a local game may be recorded: real rooms hold real people.")

const scene = (await import(pathToFileURL(path.resolve(positionals[0])))).default
const fps = Number(o.fps), stepMs = 1000 / fps
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
await mkdir(o.out, { recursive: true })

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const pages = {}
for (const [name, s] of Object.entries(scene.screens)) {
  const context = await browser.newContext({
    // Small while everybody joins: drawing the stage without a graphics card is slow.
    baseURL: base.origin, viewport: s.phone ? { width: s.width, height: s.height } : { width: 480, height: 270 }, deviceScaleFactor: (s.density ?? 1) * Number(o.scale),
    hasTouch: Boolean(s.phone), isMobile: Boolean(s.phone), locale: "en-GB"
  })
  await context.addInitScript({ path: path.join(here, "clock.js") })
  pages[name] = await context.newPage()
  pages[name].on("pageerror", (e) => console.error(`[${name}]`, e.message))
}

/** Asks from outside, because the page's own timers may be standing still. */
async function until(page, test, what, arg, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(120)) if (await page.evaluate(test, arg).catch(() => false)) return
  await page.screenshot({ path: path.join(o.out, "stuck.png") })
  throw new Error(`Waited too long for ${what}; see stuck.png`)
}

const encoders = {}
function encoder(name) {
  const file = path.join(o.out, `${scene.name}-${name}.mp4`)
  const run = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "12",
    "-g", "15", "-movflags", "+frag_keyframe+empty_moov", "-pix_fmt", "yuv420p", "-color_range", "tv", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:in_range=pc:out_range=tv", file], { stdio: ["pipe", "inherit", "inherit"] })
  return { file, write: (b) => run.stdin.write(b) || new Promise((r) => run.stdin.once("drain", r)), end: () => new Promise((r, no) => { run.on("close", (c) => (c ? no(new Error(`ffmpeg ${c}`)) : r())); run.stdin.end() }) }
}

const log = { scene: scene.name, fps, cues: [], skips: [], songStarts: [] }
try {
  await scene.setup({ pages, until, wait, base: base.origin })
  const all = Object.entries(pages)
  console.log("Everybody is in place")
  for (const [, p] of all) await p.evaluate(() => window.__film.freeze())
  for (const [name, p] of all) if (!scene.screens[name].phone) await p.setViewportSize({ width: scene.screens[name].width, height: scene.screens[name].height })
  const cdp = {}
  for (const [name, p] of all) if (scene.screens[name].film !== false && !o.rehearse) { cdp[name] = await p.context().newCDPSession(p); encoders[name] = encoder(name) }
  const zero = await pages[all[0][0]].evaluate(() => window.__film.time)

  let frame = 0
  const total = Math.round((o.check ? Math.min(1, scene.seconds) : scene.seconds) * fps)
  const began = Date.now()
  const next = async () => {
    await Promise.all(all.map(async ([name, p]) => {
      await p.evaluate((ms) => window.__film.step(ms), stepMs)
      if (!encoders[name]) return
      const { data } = await cdp[name].send("Page.captureScreenshot", { format: "jpeg", quality: 96 })
      await encoders[name].write(Buffer.from(data, "base64"))
    }))
    frame += 1
    if (frame % fps === 0) console.log(`${(frame / fps).toFixed(0)} s recorded, ${((Date.now() - began) / frame).toFixed(0)} ms a picture`)
  }
  /** Lets the game run on for that many seconds of film. */
  const run = async (seconds) => { for (let i = Math.max(1, Math.round(seconds * fps)); i > 0 && frame < total; i -= 1) await next() }
  /** Lets time pass in the game without recording it. Song seconds after it are that much further on. */
  const skip = async (seconds) => {
    for (let i = Math.round(seconds * 20); i > 0; i -= 1) await Promise.all(all.map(([, p]) => p.evaluate((ms) => window.__film.step(ms), 50)))
    log.skips.push({ at: frame / fps, seconds })
  }
  let pictures = Promise.resolve()
  const cue = (name) => {
    log.cues.push({ name, at: frame / fps })
    if (o.rehearse) for (const [screen, p] of all) pictures = Promise.all([pictures, p.screenshot({ path: path.join(o.out, `${scene.name}-${screen}-${String(log.cues.length).padStart(2, "0")}-${name}.jpg`), type: "jpeg", scale: "css" }).catch(() => {})])
    return pictures
  }
  await scene.script({ pages, run, skip, cue, wait, until })
  await run((total - frame) / fps)

  log.songStarts = (await pages[all[0][0]].evaluate(() => window.__film.songStarts)).map((s) => ({ ...s, filmAt: (s.page - zero) / 1000 + s.at }))
  for (const [name, p] of all) for (const f of await p.evaluate(() => window.__film.failures)) console.error(`[${name}]`, f)
  for (const e of Object.values(encoders)) await e.end()
  await writeFile(path.join(o.out, `${scene.name}.json`), JSON.stringify({ ...log, seconds: frame / fps }, null, 2))
  console.log(`Done: ${frame} pictures of each screen in ${o.out}`)
} finally {
  await browser.close()
}
