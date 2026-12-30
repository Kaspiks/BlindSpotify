import { useEffect, useSyncExternalStore } from "react"
import { onSound, soundOn, toggleSound } from "./mute"

/** Sounds of the TV game, made on the spot so there are no files to load. They share the mute switch with the song. */
export type Sfx = "join" | "start" | "tick" | "card" | "steal" | "wrong" | "correct" | "reveal" | "points" | "win" | "coin" | "place" | "flip"

const VOLUME = 0.42
/** A moment of warning, so the first click of a sound is not cut off. */
const LEAD = 0.012
let ctx: AudioContext | null = null
let out: GainNode | null = null
let hiss: AudioBuffer | null = null

onSound((on) => {
  if (ctx && out) out.gain.setTargetAtTime(on ? VOLUME : 0, ctx.currentTime, 0.02)
})

function ready(): boolean {
  if (typeof AudioContext === "undefined") return false
  if (!ctx) {
    ctx = new AudioContext()
    out = new GainNode(ctx, { gain: soundOn() ? VOLUME : 0 })
    out.connect(new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 8, attack: 0.002, release: 0.15 })).connect(ctx.destination)
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  // Until the first click or key the browser keeps this silent. Skip then: a late thump is worse than none.
  if (ctx.state !== "running") void ctx.resume().catch(() => {})
  return ctx.state === "running"
}

type Tone = { at?: number; from: number; to?: number; long: number; loud: number; shape?: OscillatorType; soft?: number }
function tone({ at = 0, from, to = from, long, loud, shape = "sine", soft = 0.004 }: Tone): void {
  const t = ctx!.currentTime + LEAD + at
  const osc = new OscillatorNode(ctx!, { type: shape, frequency: from })
  const gain = new GainNode(ctx!, { gain: 0 })
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + long)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(loud, t + soft)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + long)
  osc.connect(gain).connect(out!)
  osc.start(t)
  osc.stop(t + long + 0.02)
}

type Air = { at?: number; from: number; to?: number; long: number; loud: number; soft?: number; narrow?: number; kind?: BiquadFilterType }
function air({ at = 0, from, to = from, long, loud, soft = 0.003, narrow = 1, kind = "bandpass" }: Air): void {
  const t = ctx!.currentTime + LEAD + at
  const source = new AudioBufferSourceNode(ctx!, { buffer: hiss, loop: true })
  const filter = new BiquadFilterNode(ctx!, { type: kind, Q: narrow, frequency: from })
  const gain = new GainNode(ctx!, { gain: 0 })
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + long)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(loud, t + soft)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + long)
  source.connect(filter).connect(gain).connect(out!)
  source.start(t, Math.random() * 0.5)
  source.stop(t + long + 0.02)
}

const thump = (at: number, loud: number, from = 150) => tone({ at, from, to: 38, long: 0.32, loud })
/** A short brass-like stab: three slightly different saws an octave and a fifth apart. */
const stab = (at: number, note: number, long: number, loud: number) => {
  for (const [k, detune] of [[1, 0.997], [1, 1.004], [1.5, 1], [2, 1]] as const) tone({ at, from: note * k * detune, long, loud: loud / 4, shape: "sawtooth", soft: 0.012 })
}
/** Slats knocking against each other, one after another. */
const clatter = (at: number, loud: number) => {
  for (let i = 0; i < 5; i++) {
    air({ at: at + i * 0.034, from: 1500 + i * 260, long: 0.05, loud, narrow: 5 })
    tone({ at: at + i * 0.034, from: 310 + i * 45, to: 180, long: 0.06, loud: loud * 0.6, shape: "triangle" })
  }
}

const PLAY: Record<Sfx, () => void> = {
  join: () => { thump(0, 0.8); air({ from: 900, to: 300, long: 0.12, loud: 0.3 }); tone({ at: 0.07, from: 330, to: 660, long: 0.16, loud: 0.22, shape: "triangle" }) },
  start: () => { air({ from: 250, to: 6000, long: 0.55, loud: 0.45, soft: 0.45, narrow: 0.8 }); thump(0.52, 1, 190); stab(0.52, 196, 0.6, 0.55); clatter(0.12, 0.3) },
  tick: () => { tone({ from: 1250, to: 900, long: 0.045, loud: 0.12, shape: "square" }); thump(0, 0.22, 95) },
  card: () => { air({ from: 5200, to: 700, long: 0.16, loud: 0.4 }); thump(0.09, 0.8, 170); tone({ at: 0.1, from: 520, to: 1040, long: 0.22, loud: 0.2, shape: "square" }) },
  steal: () => { clatter(0, 0.4); thump(0.13, 1, 210); for (let i = 0; i < 3; i++) stab(0.13 + i * 0.2, i % 2 ? 233 : 330, 0.19, 0.6); air({ at: 0.12, from: 3200, to: 200, long: 0.5, loud: 0.45, kind: "lowpass" }) },
  wrong: () => { thump(0, 1, 120); tone({ from: 175, to: 98, long: 0.5, loud: 0.62, shape: "sawtooth" }); tone({ from: 166, to: 92, long: 0.5, loud: 0.62, shape: "sawtooth" }); clatter(0.03, 0.25) },
  correct: () => { stab(0, 392, 0.16, 1.1); stab(0.12, 587, 0.45, 1.3) },
  // Starts with the same 450 ms of silence as the picture.
  reveal: () => {
    air({ at: 0.24, from: 300, to: 5000, long: 0.21, loud: 0.22, soft: 0.2 })
    thump(0.45, 1, 260)
    tone({ at: 0.45, from: 72, to: 27, long: 1.3, loud: 0.8 })
    air({ at: 0.45, from: 7000, to: 160, long: 1.1, loud: 0.75, kind: "lowpass" })
    clatter(0.47, 0.35)
    ;[1047, 1319, 1568, 2093, 2637].forEach((note, i) => tone({ at: 0.62 + i * 0.06, from: note, long: 1.1 - i * 0.1, loud: 0.12, shape: "triangle" }))
    stab(0.62, 262, 0.9, 0.5)
  },
  points: () => [784, 988, 1175].forEach((note, i) => tone({ at: i * 0.06, from: note, long: 0.24, loud: 0.5, shape: "square" })),
  coin: () => { for (const [i, note] of [2093, 3136, 4699].entries()) tone({ at: 0.5, from: note, long: 0.5 - i * 0.12, loud: 0.3 - i * 0.07 }); air({ from: 1800, to: 4200, long: 0.45, loud: 0.12, soft: 0.2 }); thump(0.5, 0.45, 180); tone({ at: 0.62, from: 2637, long: 0.22, loud: 0.14 }) },
  place: () => { air({ from: 3800, to: 900, long: 0.09, loud: 0.4 }); thump(0.05, 0.9, 140); air({ at: 0.05, from: 1300, long: 0.05, loud: 0.45, narrow: 3 }) },
  flip: () => { air({ from: 700, to: 5200, long: 0.17, loud: 1, soft: 0.1 }); air({ at: 0.16, from: 2600, long: 0.05, loud: 1, narrow: 3 }) },
  win: () => {
    ;[[0, 262], [0.16, 262], [0.32, 330], [0.48, 392], [0.8, 330], [0.96, 523]].forEach(([at, note], i) => stab(at!, note!, i === 5 ? 1.7 : 0.2, 0.75))
    for (const at of [0, 0.48, 0.96]) thump(at, 1, 200)
    air({ at: 0.96, from: 8000, to: 1500, long: 1.8, loud: 0.3, kind: "highpass" })
    ;[1047, 1319, 1568, 2093].forEach((note, i) => tone({ at: 1.05 + i * 0.09, from: note, long: 1, loud: 0.12, shape: "triangle" }))
  }
}

export function sfx(kind: Sfx): void {
  if (soundOn() && !document.hidden && ready()) PLAY[kind]()
}

/** The mute switch for everything the TV plays. Also listens for the M key and wakes the sound up on the first click or key. */
export function useSoundSwitch(): { on: boolean; toggle: () => void } {
  const on = useSyncExternalStore(onSound, soundOn, () => true)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      ready()
      if (event.key.toLowerCase() !== "m" || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest("input, textarea, select")) return
      toggleSound()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("pointerdown", ready)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("pointerdown", ready)
    }
  }, [])
  return { on, toggle: toggleSound }
}
