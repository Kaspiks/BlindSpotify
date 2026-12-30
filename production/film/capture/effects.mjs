#!/usr/bin/env node
// Saves the game's own sounds (app/javascript/live_room/fx/sfx.ts) as WAV files.  node effects.mjs <folder>
import { createRequire } from "node:module"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"

const { chromium } = createRequire(import.meta.url)("playwright")
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
const folder = process.argv[2]
if (!folder) throw new Error("Which folder?")
await mkdir(folder, { recursive: true })
const names = ["join", "start", "tick", "card", "steal", "wrong", "correct", "reveal", "points", "win", "coin", "place", "flip"]
const { outputFiles: [bundle] } = await build({ entryPoints: [path.join(root, "app/javascript/live_room/fx/sfx.ts")], bundle: true, write: false, format: "iife", globalName: "game" })

function wav(samples, rate) {
  const out = Buffer.alloc(44 + samples.length * 2)
  out.write("RIFF", 0); out.writeUInt32LE(36 + samples.length * 2, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34)
  out.write("data", 36); out.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((s, i) => out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2))
  return out
}

const browser = await chromium.launch()
try {
  for (const name of names) {
    const page = await browser.newPage()
    // The page's storage, which the mute switch reads, needs a real address.
    await page.route("http://sounds.test/", (r) => r.fulfill({ contentType: "text/html", body: "" }))
    await page.goto("http://sounds.test/")
    await page.evaluate(() => {
      window.AudioContext = class { constructor() { const c = new OfflineAudioContext(1, 48000 * 3.2, 48000); Object.defineProperty(c, "state", { value: "running" }); window.made = c; return c } }
    })
    await page.addScriptTag({ content: bundle.text })
    const samples = await page.evaluate(async (n) => { game.sfx(n); return Array.from((await window.made.startRendering()).getChannelData(0)) }, name)
    let end = samples.length
    while (end > 480 && Math.abs(samples[end - 1]) < 0.0005) end -= 1
    if (end <= 480) throw new Error(`${name} is silent`)
    await writeFile(path.join(folder, `${name}.wav`), wav(samples.slice(0, end), 48000))
    await page.close()
  }
  console.log(`${names.length} sounds in ${folder}`)
} finally {
  await browser.close()
}
