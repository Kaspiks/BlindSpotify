import type { StageHit, StageScene, StageState } from "../live_room/fx/stage/types"
import { SLATS } from "../live_room/ui/coverSlats"
import { clamp, lerp, light, smooth, type Vec3 } from "./math"

export const SLAT_COLOURS: Vec3[] = ["#ff6242", "#ff9bcb", "#ffc52e", "#6fc3ff", "#35c98a"].map(light)
/** Where each slat hangs. The floor is y = 0. */
export const SLAT_Y = [7.2, 5.65, 4.1, 2.55, 1.0]
const WHITE: Vec3 = [1, 0.96, 0.9]
const RED: Vec3 = [1, 0.1, 0.04]

export type SlatPose = { tilt: number; tiltSpeed: number; y: number; ySpeed: number; push: number; roll: number; level: number; live: number; dead: number; glow: number; buckle: number }
/** `lamp` is where the light itself comes from and how it looks, when that is not simply the beam. */
export type Cone = { from: Vec3; to: Vec3; wide: number; colour: Vec3; power: number; lamp?: { at: Vec3; aim: Vec3; colour: Vec3; strength: number } }
export type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; ax: number; ay: number; az: number; turn: number; spin: number; size: number; colour: Vec3; hot: number; life: number; age: number; drag: number }

export type Look = { eye: Vec3; at: Vec3; shift: Vec3; roll: number; fov: number; lamp: number; day: number; alarm: number; key: number; exposure: number; lines: number; rays: number; podium: number; calm: number }

export const LOOKS: Record<StageScene, Look> = {
  lobby: { eye: [-6, 2.0, 19], at: [0.3, 4.3, 0], shift: [0.12, 0.1, 0], roll: -0.035, fov: 37, lamp: 1, day: 0, alarm: 0, key: 0.95, exposure: 1.05, lines: 0, rays: 1, podium: 0, calm: 0 },
  menu: { eye: [-7, 2.0, 23], at: [0.3, 4.3, 0], shift: [0.42, 0.02, 0], roll: -0.03, fov: 37, lamp: 1, day: 0, alarm: 0, key: 0.95, exposure: 1.05, lines: 0, rays: 1, podium: 0, calm: 0 },
  loading: { eye: [-3.2, 3.0, 21.6], at: [0.1, 4.2, 0], shift: [0.34, 0.07, 0], roll: -0.015, fov: 36, lamp: 0.8, day: 0, alarm: 0, key: 0.55, exposure: 1, lines: 0, rays: 1, podium: 0, calm: 0 },
  guess: { eye: [-5.2, 2.6, 22.2], at: [0.1, 4.2, 0], shift: [0.34, 0.07, 0], roll: -0.03, fov: 36, lamp: 1.25, day: 0, alarm: 0, key: 0.62, exposure: 1.1, lines: 0, rays: 1.1, podium: 0, calm: 0 },
  table: { eye: [-3.4, 3.4, 31], at: [0.1, 4.2, 0], shift: [0.12, 0.42, 0], roll: -0.012, fov: 36, lamp: 0.5, day: 0, alarm: 0, key: 0.5, exposure: 0.95, lines: 0, rays: 0.4, podium: 0, calm: 0 },
  steal: { eye: [-5, 1.5, 20.6], at: [0, 4.4, 0], shift: [0.35, 0.1, 0], roll: 0.075, fov: 39, lamp: 0.95, day: 0, alarm: 1, key: 0.5, exposure: 1.05, lines: 0.75, rays: 0.9, podium: 0, calm: 0 },
  reveal: { eye: [0, 3.4, 15.4], at: [0, 4.05, 0], shift: [0, 0.04, 0], roll: 0, fov: 37, lamp: 0.95, day: 1, alarm: 0, key: 0.8, exposure: 1.05, lines: 0, rays: 0.35, podium: 0, calm: 0 },
  finish: { eye: [0, 2.7, 18.2], at: [0, 4.15, 0], shift: [0, 0.12, 0], roll: 0, fov: 36, lamp: 0.55, day: 0, alarm: 0, key: 0.85, exposure: 1.1, lines: 0, rays: 0.9, podium: 1, calm: 1 }
}
const START: Look = { ...LOOKS.loading, lamp: 0, eye: [0, 4, 24] }

/** Seconds of dark before the slats fly open. */
export const HOLD = 0.45
/** Reveal order: from the middle outwards. */
const BLAST = [0.13, 0.05, 0, 0.05, 0.13]
const MAX_BITS = 220

/** Decides where everything on the stage is at each moment. Knows nothing about drawing. */
export class Director {
  time = 0
  look: Look = structuredClone(START)
  slats: SlatPose[] = SLAT_Y.map((y) => ({ tilt: 0, tiltSpeed: 0, y, ySpeed: 0, push: 0, roll: 0, level: 0, live: 1, dead: 0, glow: 0, buckle: 0 }))
  cones: Cone[] = []
  bits: Bit[] = []
  podiums = [0, 0, 0]
  flash = 0
  flashColour: Vec3 = WHITE
  punch = 0
  shake = 0
  pulse = 0
  /** Camera shake this frame: sideways, up, roll, each about -1 to 1. */
  jolt: Vec3 = [0, 0, 0]
  tint: Vec3 = [0, 0, 0]
  private scene: StageScene | null = null
  private since = 0
  private speeds: Record<string, number> = {}
  private flashes: number[] = []
  private queue: { at: number; run: () => void }[] = []

  constructor(private readonly still: boolean) {}

  /** Seconds since the slats flew open in a reveal; negative while they are still shut. */
  get opened(): number {
    return this.since - HOLD
  }

  set(scene: StageScene, won = true): void {
    if (scene === this.scene) return
    const first = this.scene === null
    this.scene = scene
    this.since = 0
    this.queue = []
    if (this.still) return
    if (scene === "steal") {
      this.later(0.13, () => { this.shake = Math.max(this.shake, 0.95); this.punch = 1; this.light(0.42, RED) })
    }
    if (scene === "reveal") {
      this.later(HOLD, () => {
        this.shake = 1
        this.punch = 1
        this.light(0.5, WHITE)
        this.throwSlats(first ? 40 : 110)
      })
    }
    if (scene === "finish") {
      for (const [i, at] of [0.35, 0.65, 1.0].entries()) this.later(at, () => (this.shake = Math.max(this.shake, 0.35 + i * 0.12)))
      this.later(1.05, () => { this.punch = 0.6; this.light(0.35, SLAT_COLOURS[2]!); if (won) this.confetti(90) })
      for (let i = 1; won && i < 6; i++) this.later(1.05 + i * 1.6, () => this.confetti(34))
    }
    if (scene === "guess" || scene === "table") this.later(0.02, () => (this.pulse = 1))
  }

  /** `at` is a place on the stage; Stage.hit finds it from a place on the screen. */
  hit(kind: StageHit, at: Vec3, colour?: string): void {
    if (this.still) return
    const c = colour ? light(colour) : SLAT_COLOURS[2]!
    switch (kind) {
      case "join": this.shake = Math.max(this.shake, 0.42); this.pulse = 1; this.sparks(at, c, 26, 5); break
      case "start": this.shake = Math.max(this.shake, 0.7); this.punch = 0.8; this.light(0.35, WHITE); this.pulse = 1; break
      case "card": this.shake = Math.max(this.shake, 0.6); this.punch = 0.7; this.light(0.22, c); this.sparks(at, c, 44, 8); this.pulse = 1; break
      case "steal": this.shake = 1; this.punch = 1; this.light(0.4, RED); break
      case "wrong": this.shake = Math.max(this.shake, 0.75); this.slats.forEach((s, i) => { s.tiltSpeed -= 9; s.roll += (i % 2 ? 1 : -1) * 0.02 }); break
      case "reveal": this.shake = 1; this.punch = 1; this.light(0.5, WHITE); break
      case "points": this.shake = Math.max(this.shake, 0.3); this.sparks(at, c, 34, 7); break
      // It is in the air first.
      case "coin": this.later(0.5, () => { this.shake = Math.max(this.shake, 0.28); this.sparks(at, c, 14, 1.1) }); break
      case "win": this.shake = Math.max(this.shake, 0.8); this.punch = 0.8; this.confetti(90); break
    }
  }

  step(dt: number, state: StageState): void {
    this.set(state.scene, !state.cast || state.cast.some((a) => a.mood === "winner"))
    this.time += dt
    this.since = this.still ? 9 : this.since + dt
    for (const q of this.queue.filter((q) => q.at <= this.since)) q.run()
    this.queue = this.queue.filter((q) => q.at > this.since)

    const levels = state.levels()
    const scene = state.scene
    const t = this.time
    const { opened } = this
    const dark = scene === "reveal" && opened < 0
    const goal = LOOKS[scene]
    // The camera travels, the light snaps.
    const travel = scene === "steal" ? 0.16 : scene === "reveal" && !dark ? 0.2 : 0.42
    const quick = this.still ? 1 : 1 - Math.exp(-dt * (scene === "steal" || scene === "reveal" ? 16 : 5))
    const l = this.look
    for (const k of ["eye", "at", "shift"] as const) for (let i = 0; i < 3; i++) l[k][i] = this.glide(`${k}${i}`, l[k][i]!, goal[k][i]!, travel, dt)
    l.roll = this.glide("roll", l.roll, goal.roll, travel, dt)
    l.fov = this.glide("fov", l.fov, goal.fov, travel, dt)
    for (const k of ["day", "alarm", "key", "exposure", "lines", "rays", "podium", "calm"] as const) l[k] = lerp(l[k], dark && k !== "alarm" && k !== "lines" ? (k === "day" ? 0 : k === "key" ? 0.2 : k === "rays" ? 0 : l[k]) : goal[k], quick)
    if (scene === "steal") l.lines = lerp(goal.lines, 0.16, smooth(0.5, 1.4, this.since))

    const beat = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * lerp(1, 2, state.intensity))
    let lamp = goal.lamp
    if (dark) lamp = 0.03
    else if (scene === "reveal") lamp = lerp(2.3, goal.lamp, smooth(0, 0.55, opened))
    else if (scene === "steal") lamp *= 0.75 + 0.35 * Math.sin(t * 7)
    else if (scene === "guess" || scene === "table") lamp *= 1 + state.intensity * 0.45 * beat
    l.lamp = lerp(l.lamp, lamp, this.still ? 1 : 1 - Math.exp(-dt * (dark ? 22 : 14)))

    this.slats.forEach((s, i) => {
      const part = state.parts[SLATS[i]!] ?? "on"
      const playing = scene === "guess" || scene === "table" || scene === "steal"
      const level = clamp((this.still ? 0.45 : (levels[i] ?? 0)) * (part === "off" ? 0 : 1))
      s.level = this.still ? level : lerp(s.level, level, 1 - Math.exp(-dt * (level > s.level ? 26 : 9)))
      const ease = this.still ? 1 : 1 - Math.exp(-dt * 12)
      s.live = lerp(s.live, part === "off" && playing ? 0 : 1, ease)
      s.dead = lerp(s.dead, part === "off" && playing ? 1 : 0, ease)
      s.glow = lerp(s.glow, part === "boost" && playing ? 1 : 0, ease)

      let tilt = 0, y = SLAT_Y[i]!, roll = 0, push = 0, buckle = 0, stiff = 190, damp = 15
      if (scene === "lobby" || scene === "menu") {
        tilt = -(0.62 + 0.34 * Math.sin(t * 0.55 - i * 0.7)) - this.pulse * 0.25
        buckle = 0.05
        stiff = 60
      } else if (scene === "loading") {
        const turn = (t * 0.55 - i * 0.13) % 1
        tilt = -Math.PI * 0.44 * (0.5 - 0.5 * Math.cos(turn * Math.PI * 2))
      } else if (scene === "guess" || scene === "table") {
        tilt = -(0.25 + s.level * 0.56 + (part === "boost" ? 0.14 : 0) + this.pulse * 0.2)
        push = s.level * 0.42
        buckle = 0.035 + s.level * 0.13
      } else if (scene === "steal") {
        tilt = -0.10 - s.level * 0.16 - 0.05 * Math.sin(t * 7 + i)
        push = 0.1
        stiff = 900
        damp = 34
      } else if (scene === "reveal") {
        if (opened < BLAST[i]!) { stiff = 900; damp = 40 }
        else { tilt = -1.52; y = [8.45, 8.12, 7.79, 0.62, 0.3][i]!; stiff = 260; damp = 21 }
      } else {
        tilt = -1.2 - 0.1 * Math.sin(t * 0.6 + i)
        y = 8.5 - i * 0.36
        stiff = 90
        damp = 14
      }
      if (part === "off" && playing) { tilt = -0.02; push = -0.05; buckle = 0; roll = (i % 2 ? 1 : -1) * 0.026; stiff = 700; damp = 30 }

      if (this.still) { s.tilt = tilt; s.y = y; s.roll = roll; s.push = push; s.buckle = buckle; return }
      // Springs, in small even steps so a slow screen does not make them explode.
      const steps = Math.max(1, Math.ceil(dt / 0.008))
      for (let n = 0; n < steps; n++) {
        const h = dt / steps
        s.tiltSpeed += ((tilt - s.tilt) * stiff - s.tiltSpeed * damp) * h
        s.tilt += s.tiltSpeed * h
        s.ySpeed += ((y - s.y) * Math.min(stiff, 240) - s.ySpeed * 22) * h
        s.y += s.ySpeed * h
      }
      s.roll = lerp(s.roll, roll, ease)
      s.push = lerp(s.push, push, 1 - Math.exp(-dt * 18))
      s.buckle = lerp(s.buckle, buckle, 1 - Math.exp(-dt * 10))
    })

    this.podiums = this.podiums.map((p, i) => {
      const up = scene === "finish" && (this.still || this.since > [1, 0.65, 0.35][i]! - 0.3) ? 1 : 0
      return this.still ? up : lerp(p, up, 1 - Math.exp(-dt * 11))
    })
    this.aimCones(scene, t)
    this.mixTint(l)

    this.flash = Math.max(0, this.flash - dt * 4 * Math.max(0.35, this.flash))
    this.punch *= Math.exp(-dt * 6.5)
    this.pulse *= Math.exp(-dt * 4)
    this.shake = Math.max(0, this.shake - dt * 1.9)
    const k = this.shake ** 2
    this.jolt = [k * wobble(t, 1), k * wobble(t, 2), k * wobble(t, 3)]
    this.moveBits(dt)
  }

  private aimCones(scene: StageScene, t: number): void {
    const cones: Cone[] = []
    const power = this.still ? 1 : smooth(0, 0.8, this.since)
    if (scene === "lobby" || scene === "menu" || scene === "loading") {
      for (let i = 0; i < 4; i++) {
        const side = i < 2 ? -1 : 1
        const swing = Math.sin(t * 0.35 + i * 1.7)
        cones.push({ from: [side * (6 + (i % 2) * 3.4), 11, 1.5], to: [side * 3 + swing * 5, 0, 5 + (i % 2) * 2], wide: 1.7, colour: SLAT_COLOURS[[0, 3, 4, 2][i]!]!, power: 0.20 * power })
      }
    } else if (scene === "guess" || scene === "table") {
      const s = this.slats
      cones.push(
        { from: [-9.5, 11, 3], to: [-7 + s[0]!.level * 1.5, 0, 6.5], wide: 1.5, colour: SLAT_COLOURS[0]!, power: 0.05 + s[0]!.level * 0.22 },
        { from: [9.5, 11, 3], to: [7 - s[1]!.level * 1.5, 0, 6.5], wide: 1.5, colour: SLAT_COLOURS[1]!, power: 0.05 + s[1]!.level * 0.22 }
      )
    } else if (scene === "steal") {
      for (let i = 0; i < 4; i++) {
        const turn = t * 2.4 + (i * Math.PI) / 2
        cones.push({ from: [i < 2 ? -9.3 : 9.3, 9.2, 0.6], to: [(i < 2 ? -9.3 : 9.3) + Math.cos(turn) * 13, 3 + Math.sin(turn * 0.5) * 5, 6 + Math.sin(turn) * 6], wide: 2.3, colour: RED, power: 0.42 * power })
      }
    } else if (scene === "finish") {
      const warm: Vec3 = [1, 0.92, 0.78]
      for (const [i, x] of [0, -5.4, 5.4].entries()) cones.push({ from: [x * 1.5 + Math.sin(t * 0.7 + i) * 0.3, 11.5, 4.5], to: [x, 0, 3], wide: i ? 1.9 : 2.5, colour: warm, power: (i ? 0.22 : 0.38) * this.podiums[i]! })
      for (let i = 0; i < 2; i++) cones.push({ from: [i ? 9 : -9, 11, -1], to: [Math.sin(t * 0.5 + i * 3) * 9, 0, 6], wide: 1.6, colour: SLAT_COLOURS[i ? 1 : 3]!, power: 0.16 * power })
    }
    this.cones = cones
  }

  /** The average colour of the light that gets through, for the haze, the rims and the floor. */
  private mixTint(l: Look): void {
    const sum: Vec3 = [0, 0, 0]
    let weight = 0.001
    this.slats.forEach((s, i) => {
      const w = (0.35 + s.level) * s.live
      weight += w
      for (let c = 0; c < 3; c++) sum[c] = sum[c]! + SLAT_COLOURS[i]![c]! * w
    })
    this.tint = sum.map((v, c) => lerp(lerp(v / weight, WHITE[c]!, l.day), RED[c]!, l.alarm)) as Vec3
  }

  /** Moves like something heavy: speeds up, slows down, stops without swinging past. */
  private glide(name: string, from: number, to: number, seconds: number, dt: number): number {
    if (this.still) return to
    const w = 2 / seconds, x = w * dt, fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
    const away = from - to, speed = this.speeds[name] ?? 0, push = (speed + w * away) * dt
    this.speeds[name] = (speed - w * push) * fade
    return to + (away + push) * fade
  }

  private later(at: number, run: () => void): void {
    this.queue.push({ at, run })
  }

  /** At most three flashes in any second, whatever the game does. */
  private light(amount: number, colour: Vec3): void {
    this.flashes = this.flashes.filter((f) => this.time - f < 1)
    if (this.flashes.length >= 3) return
    this.flashes.push(this.time)
    this.flash = amount
    this.flashColour = colour
  }

  private add(bit: Partial<Bit> & Pick<Bit, "x" | "y" | "z" | "colour">): void {
    if (this.bits.length >= MAX_BITS) this.bits.shift()
    const r = () => Math.random() * 2 - 1
    this.bits.push({ vx: 0, vy: 0, vz: 0, ax: r(), ay: r(), az: r() * 0.4, turn: Math.random() * 6, spin: r() * 9, size: 0.3, hot: 0, life: 4, age: 0, drag: 0.7, ...bit })
  }

  private throwSlats(count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2, speed = 5 + Math.random() * 15
      this.add({ x: Math.cos(angle) * 3, y: 4.1 + Math.sin(angle) * 1.6, z: 1, vx: Math.cos(angle) * speed * 1.25, vy: Math.sin(angle) * speed * 0.7 + 3, vz: 3 + Math.random() * 9, spin: (Math.random() * 2 - 1) * 14, size: 0.16 + Math.random() * 0.24, colour: SLAT_COLOURS[i % 5]!, drag: 1.5, life: 5 })
    }
  }

  private confetti(count: number): void {
    for (let i = 0; i < count; i++)
      this.add({ x: (Math.random() * 2 - 1) * 11, y: 9.5 + Math.random() * 4, z: Math.random() * 9, vy: -1 - Math.random(), vx: (Math.random() * 2 - 1) * 1.4, spin: (Math.random() * 2 - 1) * 8, size: 0.14 + Math.random() * 0.17, colour: SLAT_COLOURS[i % 5]!, drag: 2.4, life: 8 })
  }

  private sparks([x, y, z]: Vec3, colour: Vec3, count: number, power: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = power * (0.6 + Math.random() * 1.9)
      const vx = Math.cos(a) * v, vy = Math.sin(a) * v * 0.8 + 3
      // Streaks start pointing the way they fly.
      this.add({ x, y, z, vx, vy, vz: Math.random() * 4, ax: 0, ay: 0, az: 1, turn: Math.atan2(vy, vx), spin: 0, size: 0.07 + v * 0.018, colour, hot: 1, life: 0.45 + Math.random() * 0.5, drag: 1.2 })
    }
  }

  private moveBits(dt: number): void {
    for (const b of this.bits) {
      const slow = Math.exp(-dt * b.drag)
      b.age += dt
      b.vx *= slow
      b.vz *= slow
      b.vy = b.vy * slow - 9.2 * dt
      if (!b.hot) b.vx += Math.sin(b.age * 3 + b.turn) * dt * 2.2
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      b.turn += b.spin * dt
      if (b.hot) b.turn = Math.atan2(b.vy, b.vx)
      if (b.y < 0.05 && b.vy < 0) { b.y = 0.05; b.vy = b.hot ? -b.vy * 0.4 : 0; b.vx *= 0.8; b.vz *= 0.8; b.spin = 0; if (!b.hot) { b.ax = 0; b.ay = 1; b.az = 0 } }
    }
    this.bits = this.bits.filter((b) => b.age < b.life)
  }
}

/** Smooth, never repeating, about -1 to 1. */
const wobble = (t: number, seed: number) => (Math.sin(t * 61 + seed * 12.9) + Math.sin(t * 43.7 + seed * 4.1) + Math.sin(t * 87.3 + seed * 7.7)) / 2.4
