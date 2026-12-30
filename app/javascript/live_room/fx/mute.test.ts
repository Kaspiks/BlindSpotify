import { beforeEach, describe, expect, it, vi } from "vitest"

const saved = new Map<string, string>()

/** A fresh page: the module reads what the tab kept. */
async function page() {
  vi.resetModules()
  return import("./mute")
}

describe("mute", () => {
  beforeEach(() => {
    saved.clear()
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
      removeItem: (key: string) => saved.delete(key)
    })
  })

  it("starts with sound and tells everyone when it changes", async () => {
    const { onSound, soundOn, toggleSound } = await page()
    const heard: boolean[] = []
    const forget = onSound((on) => heard.push(on))
    expect(soundOn()).toBe(true)
    toggleSound()
    toggleSound()
    forget()
    toggleSound()
    expect(heard).toEqual([false, true])
    expect(soundOn()).toBe(false)
  })

  it("stays muted when the TV page reloads", async () => {
    ;(await page()).toggleSound()
    expect((await page()).soundOn()).toBe(false)
  })

  it("works where the browser refuses to store anything", async () => {
    const refuse = () => { throw new Error("no storage") }
    vi.stubGlobal("sessionStorage", { getItem: refuse, setItem: refuse, removeItem: refuse })
    const { soundOn, toggleSound } = await page()
    toggleSound()
    expect(soundOn()).toBe(false)
  })
})

describe("the song", () => {
  it("is muted at the very end, so cards that change its volume cannot bring it back", async () => {
    vi.resetModules()
    vi.stubGlobal("sessionStorage", undefined)
    class Param {
      value = 1
      cancelScheduledValues() { return this }
      setValueAtTime(v: number) { this.value = v; return this }
      setTargetAtTime(v: number) { this.value = v; return this }
      linearRampToValueAtTime(v: number) { this.value = v; return this }
    }
    class Node {
      to: unknown[] = []
      frequency = new Param(); Q = new Param(); gain = new Param()
      constructor(_ctx?: unknown, options?: { gain?: number }) { if (options?.gain !== undefined) this.gain.value = options.gain }
      connect(next: unknown) { this.to.push(next); return next }
      disconnect() {}
    }
    const gains: Node[] = []
    class Gain extends Node {
      constructor(ctx?: unknown, options?: { gain?: number }) { super(ctx, options); gains.push(this) }
    }
    const speakers = { speakers: true }
    vi.stubGlobal("AudioContext", class { currentTime = 0; state = "running"; destination = speakers; close() { return Promise.resolve() } resume() { return Promise.resolve() } addEventListener() {} })
    vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} })
    vi.stubGlobal("GainNode", Gain)
    vi.stubGlobal("BiquadFilterNode", Node)
    vi.stubGlobal("DynamicsCompressorNode", Node)
    const { toggleSound } = await import("./mute")
    const { TvAudio } = await import("../tv/tvAudio")
    const { originalMix } = await import("../tv/cards")
    const audio = new TvAudio(() => {})
    const last = gains.find((g) => g.to.includes(speakers))!
    expect(last.gain.value).toBe(1)
    toggleSound()
    expect(last.gain.value).toBe(0)
    audio.applyMix({ ...originalMix(), quiet: true })
    audio.applyMix(originalMix())
    expect(last.gain.value).toBe(0)
    toggleSound()
    expect(last.gain.value).toBe(1)
    audio.dispose()
  })
})
