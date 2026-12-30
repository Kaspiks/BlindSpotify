import { onSound, soundOn } from "../fx/mute"
import { STEMS, originalMix, partLevel, type Mix, type Stem } from "./cards"
import { STEP_SECONDS, SongDownload } from "./songDownload"

export type SongSound = {
  /** The whole song in one file. */
  url: string
  /** The same song as separate stems, when it has been split. */
  layers: { name: string; url: string; part?: string }[]
  /** How long it is, when that is known. Anything longer than LONG starts before it has arrived completely. */
  seconds?: number
}

type Part = { stem: Stem | null; part?: string; buffer: AudioBuffer }

type Voice = { source: AudioBufferSourceNode; fade: GainNode }

/** Listens to one part before its volume is changed, so its own loudest moment is what counts as full. */
type Ear = { analyser: AnalyserNode; samples: Float32Array<ArrayBuffer>; peak: number }

/** Seconds a change takes, so cards slide in instead of clicking. */
const GLIDE = 0.15

/** Seconds in which a longer version of a part takes over from the one that is playing. */
const SEAM = 0.03

/** Seconds. Shorter songs are quick to download in one piece. */
const LONG = 45

/** The filter lets everything through. */
const OPEN = 15_500

/** Seconds of decoded sound, all parts together, that a TV browser holds in stereo (about 300 MB). More is kept in mono. */
const STEREO_SECONDS = 1200

/** Below this a part counts as silent instead of being scaled up. */
const SILENCE = 0.0008
/** Upper edges in Hz of the five bands that stand in for the parts of a song that is not split. */
const BANDS = [120, 350, 1200, 4000, 12_000]

/**
 * Plays the current song on the TV. A whole song in ten parts is about 30 MB, so it starts once the first seconds of
 * every part are there, and longer versions take over while it plays. Stems start at the same instant and share one
 * speed, which keeps them together.
 */
export class TvAudio {
  /** Up to ten parts of a song are held decoded. This rate needs a quarter less memory and loses only the top the MP3s have hardly anything in. */
  private readonly ctx = new AudioContext({ sampleRate: 32_000 })
  private readonly tone = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: OPEN })
  private readonly volume = new GainNode(this.ctx)
  /** Last before the speakers, so the song goes on and the stage keeps moving while it is muted. */
  private readonly master = new GainNode(this.ctx, { gain: soundOn() ? 1 : 0 })
  private readonly forgetMute = onSound((on) => this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02))
  private loadedUrl: string | null = null
  private parts: Part[] = []
  private playing: (Voice & { stem: Stem | null; part?: string; gain: GainNode; ear: Ear })[] = []
  private current: SongDownload | null = null
  private next: SongDownload | null = null
  /** Where in the song it was at the time `at`, and the speed it is gliding to from the one before. */
  private clock = { at: 0, position: 0, rate: 1, before: 1 }
  private endsAt: number | null = null
  private mix = originalMix()
  private spectrum: Uint8Array<ArrayBuffer> | null = null
  private resumeAfterGesture: (() => void) | null = null

  /** `onBlocked(true)` means the browser wants a click or key press before it allows sound. */
  constructor(private readonly onBlocked: (blocked: boolean) => void) {
    // Turned-up stems can add up to more than full volume.
    const limiter = new DynamicsCompressorNode(this.ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.1 })
    this.tone.connect(this.volume).connect(limiter).connect(this.master).connect(this.ctx.destination)
    this.onGesture = this.onGesture.bind(this)
    window.addEventListener("pointerdown", this.onGesture)
    window.addEventListener("keydown", this.onGesture)
  }

  /** Starts to download a song that will probably be next, but only as much as it needs to begin at once. */
  prepare(song: SongSound): void {
    const key = JSON.stringify(song)
    if (this.next?.key === key || this.current?.key === key) return
    this.next?.cancel()
    const next = (this.next = downloadOf(song, key))
    next.upTo(1).catch(() => {
      if (this.next === next) this.next = null
    })
  }

  /** The current song has arrived completely, so the connection is free. */
  get settled(): boolean {
    return !this.current || this.current.complete
  }

  /**
   * Resolves as soon as the song can be played from `from` seconds. The rest of a long one arrives while it plays.
   */
  async load(song: SongSound, from = 0): Promise<void> {
    const key = JSON.stringify(song)
    if (this.loadedUrl === key) return
    this.stop()
    this.parts = []
    this.loadedUrl = null
    this.current?.cancel()
    const download = this.next?.key === key ? this.next : downloadOf(song, key)
    if (this.next !== download) this.next?.cancel()
    this.next = null
    this.current = download
    try {
      const step = STEP_SECONDS.findIndex((seconds) => seconds > from + 5)
      await download.upTo(step)
      const parts = await this.decode(song, download, step)
      if (this.current !== download) throw new Error("another song was asked for")
      this.parts = parts
      this.loadedUrl = key
      void this.loadRest(song, download, step)
    } catch (error) {
      download.cancel()
      if (this.current === download) this.current = null
      throw error
    }
  }

  private async loadRest(song: SongSound, download: SongDownload, decoded: number): Promise<void> {
    try {
      while (this.current === download) {
        if (!download.complete) await download.upTo(decoded + 1)
        if (download.reached <= decoded) return
        decoded = download.reached
        const parts = await this.decode(song, download, decoded)
        if (this.current === download) this.replaceParts(parts)
      }
    } catch (error) {
      if (this.current === download) console.warn("[tv] the rest of the song did not arrive", error)
    }
  }

  /** One after another: a whole song in ten parts is close to a gigabyte otherwise. */
  private async decode(song: SongSound, download: SongDownload, step: number): Promise<Part[]> {
    const files = filesOf(song)
    const parts: Part[] = []
    for (const [i, { stem, part }] of files.entries()) {
      const buffer = await this.ctx.decodeAudioData(download.start(i, step))
      // Decided by the whole song, so the sound does not change when the rest of it arrives.
      const long = Math.max(song.seconds ?? 0, buffer.duration) * files.length > STEREO_SECONDS
      parts.push({ stem, part, buffer: long ? this.toMono(buffer) : buffer })
    }
    return parts
  }

  /** Resolves once sound is actually playing, waiting for a click or key press if the browser needs one. */
  async play(listenSeconds?: number, offset = 0): Promise<void> {
    if (!(await this.unlock())) {
      this.onBlocked(true)
      while (!(await this.unlock())) await new Promise<void>((resolve) => (this.resumeAfterGesture = resolve))
      this.onBlocked(false)
    }
    this.stop()
    const at = this.ctx.currentTime + 0.05
    this.clock = { at, position: offset, rate: this.mix.rate, before: this.mix.rate }
    this.endsAt = listenSeconds == null ? null : at + listenSeconds - offset
    this.playing = this.parts.map(({ stem, part, buffer }) => {
      const gain = new GainNode(this.ctx)
      const analyser = new AnalyserNode(this.ctx, { fftSize: 1024, smoothingTimeConstant: 0.6 })
      analyser.connect(gain).connect(this.tone)
      const voice = this.startVoice(buffer, analyser, at)
      return { stem, part, ...voice, gain, ear: { analyser, samples: new Float32Array(analyser.fftSize), peak: 0 } }
    })
    this.applyMix(this.mix)
  }

  /** Starts a part at the place in the song where the others are. */
  private startVoice(buffer: AudioBuffer, to: AudioNode, at: number): Voice {
    // Looping, because a sped up song reaches its end before the time is up.
    const source = new AudioBufferSourceNode(this.ctx, { buffer, loop: true })
    const fade = new GainNode(this.ctx)
    source.connect(fade).connect(to)
    source.playbackRate.setValueAtTime(this.rateAt(at), at)
    source.playbackRate.setTargetAtTime(this.mix.rate, at, GLIDE)
    source.start(at, this.positionAt(at) % buffer.duration)
    if (this.endsAt != null) source.stop(this.endsAt)
    return { source, fade }
  }

  /** Carries on with longer versions of the parts that are playing, without a gap. */
  private replaceParts(parts: Part[]): void {
    const heard = this.parts[0]?.buffer.duration
    this.parts = parts
    const at = this.ctx.currentTime + 0.1
    if (!this.playing.length || !heard || (this.endsAt != null && at >= this.endsAt)) return
    // If the first piece ran out it began again, and the song goes on from there.
    this.clock = { at, position: this.positionAt(at) % heard, rate: this.mix.rate, before: this.rateAt(at) }
    this.playing = this.playing.map((old, i) => {
      const voice = this.startVoice(parts[i]!.buffer, old.ear.analyser, at)
      voice.fade.gain.setValueAtTime(0, at).linearRampToValueAtTime(1, at + SEAM)
      old.fade.gain.setValueAtTime(1, at).linearRampToValueAtTime(0, at + SEAM)
      old.source.stop(at + SEAM)
      return { ...old, ...voice }
    })
  }

  /** The speed glides towards the new one the same way `setTargetAtTime` does it. */
  private rateAt(time: number): number {
    const { at, rate, before } = this.clock
    return rate + (before - rate) * Math.exp(-Math.max(0, time - at) / GLIDE)
  }

  /** Seconds of the song that have been played. */
  private positionAt(time: number): number {
    const { at, position, rate, before } = this.clock
    const passed = Math.max(0, time - at)
    return position + rate * passed + (before - rate) * GLIDE * (1 - Math.exp(-passed / GLIDE))
  }

  /** Where in the song it is right now, in seconds. */
  get position(): number {
    const seconds = this.parts[0]?.buffer.duration
    return seconds ? this.positionAt(this.ctx.currentTime) % seconds : 0
  }

  applyMix(mix: Mix): void {
    const now = this.ctx.currentTime
    if (mix.rate !== this.clock.rate) {
      this.clock = { at: now, position: this.positionAt(now), rate: mix.rate, before: this.rateAt(now) }
    }
    this.mix = mix
    const slide = (param: AudioParam, value: number) => param.setTargetAtTime(value, now, GLIDE)
    slide(this.tone.frequency, mix.muffled ? 450 : OPEN)
    slide(this.volume.gain, mix.quiet ? 0.2 : 1)
    for (const { stem, part, source, gain } of this.playing) {
      slide(source.playbackRate, mix.rate)
      slide(gain.gain, stem ? partLevel(stem, part, mix) : 1)
    }
  }

  /** How loud each part is right now, from 0 to about 1.6, in the order of STEMS. For drawing only. */
  readLevels(out: Float32Array): void {
    out.fill(0)
    const whole = this.playing.find((p) => p.stem === null)
    if (whole) return this.readBands(whole.ear.analyser, out)
    for (const { stem, gain, ear } of this.playing) {
      if (!stem) continue
      const index = STEMS.indexOf(stem)
      out[index] = Math.max(out[index] ?? 0, loudness(ear) * gain.gain.value)
    }
  }

  private readBands(analyser: AnalyserNode, out: Float32Array): void {
    this.spectrum ??= new Uint8Array(analyser.frequencyBinCount)
    analyser.getByteFrequencyData(this.spectrum)
    const hzPerBin = this.ctx.sampleRate / analyser.fftSize
    let from = 0
    BANDS.forEach((edge, band) => {
      const to = Math.max(from + 1, Math.round(edge / hzPerBin))
      let loudest = 0
      for (let i = from; i < to; i += 1) loudest = Math.max(loudest, this.spectrum![i] ?? 0)
      out[band] = (loudest / 255) ** 2
      from = to
    })
  }

  stop(): void {
    for (const { source, gain } of this.playing) {
      source.stop()
      gain.disconnect()
    }
    this.playing = []
  }

  dispose(): void {
    window.removeEventListener("pointerdown", this.onGesture)
    window.removeEventListener("keydown", this.onGesture)
    this.forgetMute()
    this.current?.cancel()
    this.next?.cancel()
    this.current = this.next = null
    this.stop()
    void this.ctx.close()
  }

  private toMono(buffer: AudioBuffer): AudioBuffer {
    if (buffer.numberOfChannels < 2) return buffer
    const mono = new AudioBuffer({ length: buffer.length, sampleRate: buffer.sampleRate, numberOfChannels: 1 })
    const [out, left, right] = [mono.getChannelData(0), buffer.getChannelData(0), buffer.getChannelData(1)]
    for (let i = 0; i < out.length; i += 1) out[i] = (left[i]! + right[i]!) / 2
    return mono
  }

  /** `resume()` stays pending, rather than failing, while the browser waits for a gesture. */
  private async unlock(): Promise<boolean> {
    if (this.ctx.state !== "running") {
      await Promise.race([this.ctx.resume(), new Promise((resolve) => window.setTimeout(resolve, 400))])
    }
    return this.ctx.state === "running"
  }

  private onGesture(): void {
    this.resumeAfterGesture?.()
    this.resumeAfterGesture = null
  }
}

function filesOf(song: SongSound): { stem: Stem | null; part?: string; url: string }[] {
  const layers = song.layers.filter((l) => (STEMS as readonly string[]).includes(l.name))
  return layers.length ? layers.map((l) => ({ stem: l.name as Stem, part: l.part, url: l.url })) : [{ stem: null, url: song.url }]
}

function downloadOf(song: SongSound, key: string): SongDownload {
  return new SongDownload(key, filesOf(song).map((f) => f.url), (song.seconds ?? 0) > LONG)
}

function loudness(ear: Ear): number {
  ear.analyser.getFloatTimeDomainData(ear.samples)
  let sum = 0
  for (const v of ear.samples) sum += v * v
  const now = Math.sqrt(sum / ear.samples.length)
  // The loudest moment slowly fades from memory, so quiet songs move as much as loud ones.
  ear.peak = Math.max(now, ear.peak * 0.999)
  return ear.peak < SILENCE ? 0 : now / ear.peak
}
