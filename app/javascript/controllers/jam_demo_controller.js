import { Controller } from "@hotwired/stimulus"

// The home page demo: a short original tune in five parts, made in the browser. Opening a slat lets its part in.
const STEP = 60 / 108 / 4 // one sixteenth note, in seconds
const STEPS = 64
const LOOKAHEAD = 0.12
const hz = (note) => 440 * 2 ** ((note - 69) / 12)

// One entry per bar, MIDI notes.
const ROOTS = [45, 41, 48, 43]
const CHORDS = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]]
const RIFF = { 0: 76, 3: 74, 6: 72, 10: 69, 12: 72, 16: 77, 19: 76, 22: 72, 28: 69, 32: 79, 35: 76, 38: 74, 42: 72, 48: 74, 51: 71, 54: 67, 58: 71, 60: 74 }
const VOICE = { 0: [69, 10], 12: [72, 6], 20: [72, 8], 30: [69, 4], 34: [67, 10], 46: [71, 4], 50: [74, 12] }

export default class extends Controller {
  static targets = ["slat", "message", "all"]
  static values = { hint: String, full: String, noSound: String, openLabel: String, shutLabel: String }

  connect() {
    this.onHide = () => { if (document.hidden) this.audio?.suspend(); else if (this.openParts().length) this.audio?.resume() }
    document.addEventListener("visibilitychange", this.onHide)
  }

  disconnect() {
    document.removeEventListener("visibilitychange", this.onHide)
    clearInterval(this.timer)
    this.audio?.close()
    this.audio = null
    this.slatTargets.forEach((slat) => slat.setAttribute("aria-pressed", "false"))
  }

  toggle({ currentTarget }) {
    this.set([currentTarget], currentTarget.getAttribute("aria-pressed") !== "true")
  }

  toggleAll() {
    this.set(this.slatTargets, this.openParts().length < this.slatTargets.length)
  }

  openParts() {
    return this.slatTargets.filter((slat) => slat.getAttribute("aria-pressed") === "true")
  }

  set(slats, open) {
    if (open && !this.start()) {
      this.messageTarget.textContent = this.noSoundValue
      return
    }
    slats.forEach((slat) => {
      slat.setAttribute("aria-pressed", String(open))
      const gain = this.parts?.[slat.dataset.part]?.gain
      gain?.setTargetAtTime(open ? 1 : 0, this.audio.currentTime, 0.03)
    })
    const count = this.openParts().length
    const all = count === this.slatTargets.length
    this.messageTarget.textContent = all ? this.fullValue : this.hintValue
    this.allTarget.textContent = all ? this.shutLabelValue : this.openLabelValue
    if (!count) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  start() {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return false
    if (!this.audio) {
      this.audio = new Context()
      const out = this.audio.createDynamicsCompressor()
      out.connect(this.audio.destination)
      this.parts = {}
      this.slatTargets.forEach(({ dataset }) => {
        const gain = this.audio.createGain()
        gain.gain.value = 0
        gain.connect(out)
        this.parts[dataset.part] = gain
      })
      const length = this.audio.sampleRate * 0.3
      this.noise = this.audio.createBuffer(1, length, this.audio.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    }
    this.audio.resume()
    if (!this.timer) {
      this.step = 0
      this.next = this.audio.currentTime + 0.05
      this.timer = setInterval(() => this.schedule(), 30)
      this.schedule()
    }
    return true
  }

  schedule() {
    if (this.next < this.audio.currentTime) this.next = this.audio.currentTime + 0.02
    while (this.next < this.audio.currentTime + LOOKAHEAD) {
      this.play(this.step, this.next)
      this.step = (this.step + 1) % STEPS
      this.next += STEP
    }
  }

  play(step, at) {
    const beat = step % 16
    const bar = Math.floor(step / 16)
    const { drums, bass, guitar, melody, vocals } = this.parts

    if ([0, 7, 10].includes(beat)) this.kick(at)
    if (beat === 4 || beat === 12) this.hiss(drums, at, 0.16, 1500, 0.5)
    if (beat % 2 === 0) this.hiss(drums, at, beat % 4 === 2 ? 0.07 : 0.03, 7000, 0.18)

    if ([0, 3, 6, 8, 11, 14].includes(beat)) {
      this.tone(bass, "sawtooth", hz(ROOTS[bar] - (beat === 11 ? 0 : 12)), at, STEP * 1.7, 0.55, 420)
    }
    if ([2, 5, 8, 10, 13].includes(beat)) {
      CHORDS[bar].forEach((note, i) => this.tone(guitar, "sawtooth", hz(note), at + i * 0.008, STEP * 1.1, 0.13, 2400))
    }
    if (RIFF[step]) this.tone(melody, "square", hz(RIFF[step]), at, STEP * 2.6, 0.12, 3200)
    if (VOICE[step]) this.sing(vocals, hz(VOICE[step][0]), at, STEP * VOICE[step][1])
  }

  envelope(out, at, length, level) {
    const gain = this.audio.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    gain.connect(out)
    return gain
  }

  tone(out, type, frequency, at, length, level, cutoff) {
    const source = new OscillatorNode(this.audio, { type, frequency })
    const filter = new BiquadFilterNode(this.audio, { type: "lowpass", frequency: cutoff, Q: 2 })
    source.connect(filter).connect(this.envelope(out, at, length, level))
    source.start(at)
    source.stop(at + length + 0.02)
  }

  kick(at) {
    const source = new OscillatorNode(this.audio, { frequency: 150 })
    source.frequency.setValueAtTime(150, at)
    source.frequency.exponentialRampToValueAtTime(44, at + 0.12)
    source.connect(this.envelope(this.parts.drums, at, 0.28, 0.9))
    source.start(at)
    source.stop(at + 0.3)
  }

  hiss(out, at, length, frequency, level) {
    const source = new AudioBufferSourceNode(this.audio, { buffer: this.noise })
    const filter = new BiquadFilterNode(this.audio, { type: "highpass", frequency })
    source.connect(filter).connect(this.envelope(out, at, length, level))
    source.start(at)
    source.stop(at + length + 0.02)
  }

  // A held "ah": one buzzing tone through the two resonances that make a vowel.
  sing(out, frequency, at, length) {
    const source = new OscillatorNode(this.audio, { type: "sawtooth", frequency })
    const wobble = new OscillatorNode(this.audio, { frequency: 5.2 })
    const depth = new GainNode(this.audio, { gain: frequency * 0.012 })
    wobble.connect(depth).connect(source.frequency)
    const gain = new GainNode(this.audio, { gain: 0 })
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(0.5, at + 0.09)
    gain.gain.setValueAtTime(0.5, at + length - 0.12)
    gain.gain.linearRampToValueAtTime(0, at + length)
    for (const [center, q] of [[760, 7], [1180, 9], [2700, 12]]) {
      const formant = new BiquadFilterNode(this.audio, { type: "bandpass", frequency: center, Q: q })
      source.connect(formant).connect(gain)
    }
    gain.connect(out)
    for (const node of [source, wobble]) {
      node.start(at)
      node.stop(at + length + 0.02)
    }
  }
}
