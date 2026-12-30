#!/usr/bin/env node
// Writes BlindJam's own tune, the one of the home page's demo, as one sound file per part.  node tune.mjs FOLDER [SECONDS]
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
const { chromium } = createRequire(import.meta.url)("playwright")
const [folder, seconds = "82"] = process.argv.slice(2)
const source = (await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../app/javascript/controllers/jam_demo_controller.js"), "utf8"))
  .replace(/^import .*$/m, "").replace("export default class extends Controller", "window.Jam = class")
await mkdir(folder, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
await page.addScriptTag({ content: `(() => {${source}\nwindow.jamStep = STEP; window.jamSteps = STEPS })()` })
for (const part of ["drums", "bass", "guitar", "melody", "vocals"]) {
  const data = await page.evaluate(async ([part, seconds]) => {
    const audio = new OfflineAudioContext(1, seconds * 48000, 48000), jam = new window.Jam()
    jam.audio = audio
    jam.parts = {}
    for (const p of ["drums", "bass", "guitar", "melody", "vocals"]) { jam.parts[p] = audio.createGain(); if (p === part) jam.parts[p].connect(audio.destination) }
    jam.noise = audio.createBuffer(1, 48000 * 0.3, 48000)
    const noise = jam.noise.getChannelData(0)
    let seed = 7
    for (let i = 0; i < noise.length; i++) { seed = (seed * 16807) % 2147483647; noise[i] = (seed / 2147483647) * 2 - 1 }
    for (let i = 0; i * window.jamStep < seconds; i++) jam.play(i % window.jamSteps, i * window.jamStep)
    const heard = (await audio.startRendering()).getChannelData(0), out = new Int16Array(heard.length)
    for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, heard[i] * 0.6)) * 32767
    let text = ""
    const bytes = new Uint8Array(out.buffer)
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  }, [part, Number(seconds)])
  const pcm = Buffer.from(data, "base64"), head = Buffer.alloc(44)
  head.write("RIFF"); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22)
  head.writeUInt32LE(48000, 24); head.writeUInt32LE(96000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40)
  await writeFile(path.join(folder, `${part}.wav`), Buffer.concat([head, pcm]))
}
await browser.close()
