// A player's character as a vinyl toy. The same name gives the same character as the flat drawing in
// controllers/fx/jammer.js, because both are built from the same choices (jammerTraits).
import { type BufferGeometry, type BufferAttribute, Group, type Material, MathUtils, Mesh, Vector3 } from "three"
import { type JammerMood, type JammerTraits, jammerPhase, jammerTraits } from "../controllers/fx/jammer.js"
import { clothMaterial, sharedPaint, type SharedPaint, skinMaterial } from "./jammer-paint.js"
import {
  type Band, band, bandGeometry, bodyShape, crownShape, eyesShape, type Face, frontOf, handShape, heightOf, KNOT,
  type MouthKind, mouthShape, shoeShape, tearShape, topShape
} from "./jammer-shapes.js"
import { drawRibbon, drawSleeve, knotShape, ribbonShape, sleeveShape } from "./jammer-soft.js"

export type { JammerMood }
export type Jammer3D = {
  /** About 1 unit tall, feet at y = 0, looking towards +z. */
  group: Group
  setMood(mood: JammerMood): void
  /** `level` is how loud the song is now, 0 to 1. */
  update(dt: number, level?: number): void
  dispose(): void
}
type Options = {
  /** For pictures: no walking or jumping, always the same moment. */
  still?: boolean
}

const UNIT = 1 / 180
const MOUTHS: Record<JammerMood, MouthKind> = { idle: "smile", listening: "smile", guessing: "hmm", happy: "laugh", sad: "sad", stealing: "sly", winner: "roar" }

// ---------- Shared by every Jammer ----------

type Kind = { body: BufferGeometry; crest?: BufferGeometry; cap?: BufferGeometry; front: Face; bands: [Band, Band] }
type Shared = { kinds: Map<number, Kind>; paint: SharedPaint; crown: ReturnType<typeof crownShape>; tear: BufferGeometry }
let shared: Shared | undefined
let living = 0

function share() {
  living++
  return (shared ??= { kinds: new Map(), paint: sharedPaint(), crown: crownShape(), tear: tearShape() })
}

function release() {
  if (--living || !shared) return
  for (const k of shared.kinds.values()) { k.body.dispose(); k.cap?.dispose(); k.crest?.dispose() }
  Object.values(shared.paint).forEach((m) => m.dispose())
  shared.crown.gold.dispose(); shared.crown.gems.dispose(); shared.tear.dispose()
  shared = undefined
}

function kindOf({ kinds }: Shared, traits: JammerTraits) {
  let kind = kinds.get(traits.kind)
  if (!kind) {
    const { body, cap, crest, smooth = body } = bodyShape(traits), up = heightOf(traits.body), all = cap ? [body, cap] : [smooth]
    kinds.set(traits.kind, (kind = { body, cap, crest, front: frontOf(smooth, cap), bands: [band([smooth], up(traits.body.face)), band(all, up(traits.body.up))] }))
  }
  return kind
}

// ---------- One Jammer ----------

export function createJammer(seed: string | number, { still = false }: Options = {}): Jammer3D {
  const traits = jammerTraits(seed), { body, colour } = traits
  const common = share(), { paint } = common, kind = kindOf(common, traits)
  const up = heightOf(body), hip = up(200), bandAt = kind.bands
  const own: (BufferGeometry | Material)[] = []
  const keep = <T extends BufferGeometry | Material>(thing: T) => (own.push(thing), thing)
  const mesh = (g: BufferGeometry, m: Material, parent: Group, shadow = true) => {
    const it = new Mesh(g, m); it.castShadow = shadow; it.receiveShadow = true; parent.add(it); return it
  }

  const group = new Group(), root = new Group(), torso = new Group(), upper = new Group()
  group.add(root); root.scale.setScalar(UNIT); root.add(torso)
  torso.position.y = hip; torso.add(upper); upper.position.y = -hip

  // Body, ears, shoes
  const skin = keep(skinMaterial(traits))
  mesh(kind.body, skin, upper)
  const crest = kind.crest && mesh(kind.crest, skin, upper)
  if (kind.cap) mesh(kind.cap, keep(skinMaterial(traits, true)), upper)
  const top = topShape(traits.top, body, colour)
  if (top.side) mesh(keep(top.side), paint.vinyl, upper)
  const mid = new Group(); mid.position.y = up(body.t); upper.add(mid)
  if (top.mid) mesh(keep(top.mid).translate(0, -up(body.t), 0), paint.vinyl, mid)
  const shoe = keep(shoeShape(colour))
  const feet = body.f ? [-1, 1].map((side) => {
    const foot = mesh(shoe, paint.vinyl, root)
    foot.position.set(side * body.f * 0.92, 0, 4); foot.rotation.y = side * 0.42
    return foot
  }) : []

  // Blindfold: it can sit over the eyes or be pushed up, and anything between
  const cloth = mesh(keep(bandGeometry(bandAt[0])), keep(clothMaterial(traits, bandAt[0].length)), upper)
  const bandReach = (x: number, y: number) => {
    let a = Math.PI / 2 // the angle on the cloth that is at x
    for (let i = 0; i < 5; i++) a = Math.acos(MathUtils.clamp(x / bandAt[0].reach(a), -0.95, 0.95))
    return Math.sin(a) * bandAt[0].reach(a) - 1.6 - Math.abs(y - bandAt[0].y) * 0.02
  }
  const knot = new Group(); upper.add(knot)
  mesh(keep(knotShape(colour.b)), paint.cloth, knot)
  const tails = [
    { mesh: mesh(keep(ribbonShape(colour.b)), paint.cloth, knot), angle: -0.12, bend: -0.7, length: 42, swing: 0, speed: 0 },
    { mesh: mesh(keep(ribbonShape(colour.bd)), paint.cloth, knot), angle: -1.2, bend: -0.3, length: 42, swing: 0, speed: 0 }
  ]

  // Arms: a hand that moves to a place, and a sleeve drawn from the shoulder to it
  const hand = keep(handShape(colour))
  const arms = [-1, 1].map((side) => {
    const it = mesh(hand, paint.vinyl, upper); it.scale.x = side
    return { side, hand: it, sleeve: mesh(keep(sleeveShape(colour.k)), paint.vinyl, upper), shoulder: new Vector3(side * (body.a - 5), up(body.ay), 5), at: new Vector3(), elbow: new Vector3() }
  })

  // Faces are made when they are first needed
  const eyeY = up(body.up + 40), bandY = bandAt[0].y
  const faces = new Map<string, BufferGeometry>()
  const face = (key: string, make: () => BufferGeometry) => { let g = faces.get(key); if (!g) faces.set(key, (g = keep(make()))); return g }
  const mouth = mesh(face("smile", () => mouthShape("smile", traits.smile, kind.front, up(body.m))), paint.gloss, upper, false)
  const open = new Group(), sly = new Group(); upper.add(open, sly)
  open.position.y = eyeY; sly.position.y = bandY
  const crownY = Math.max(up(body.t) - 12, bandAt[1].y + 14) // on top of the pushed-up blindfold
  const crown = new Group(); upper.add(crown); crown.rotation.z = 0.12
  mesh(common.crown.gold, paint.gold, crown); mesh(common.crown.gems, paint.gloss, crown, false)
  const tearX = -Math.round(body.w * 0.55), tearY = up(body.face + 26), tear = mesh(common.tear, paint.gloss, upper, false)

  // ---------- Movement ----------

  const phase = still ? 0 : jammerPhase(seed)
  let mood: JammerMood = "idle", time = phase * 20, beat = phase * 0.15, loud = 0
  let pushed = 0, drawn = -1, look = 0, sneak = 0, crowned = 0, squash = 0, squashSpeed = 0
  const pose = { y: 0, x: 0, nod: 0, lean: 0, turn: 0, tall: 1 }, target = { ...pose }
  const place = new Vector3(), bend = new Vector3(), knotWas = new Vector3()

  /** Where a hand is in each mood, and where its elbow points. */
  const reach = (side: number) => {
    const { x, y } = side < 0 ? { x: -(body.a - 5), y: up(body.ay) } : { x: body.a - 5, y: up(body.ay) }
    const s = Math.sin(time * 2.6 + side), fast = Math.sin(time * 10 + side * 0.7)
    if (mood === "happy" || mood === "winner") { place.set(x + side * (31 + fast * 5), y + 48 + fast * 3, 20); bend.set(x + side * 36, y + 4, 8) }
    else if (mood === "stealing") { place.set(x + side * (13 - s * 2), y + 21 + s * 6, 34 + s * 5); bend.set(x + side * 27, y - 2, 12) }
    else if (mood === "listening" && side < 0) {
      const r = bandAt[0].reach(Math.PI - 0.12); place.set(-r - 1, bandY - 3 + Math.sin(beat * Math.PI * 2) * 1.5, 26); bend.set(Math.min(-r - 6, x - 24), (y + bandY) / 2 - 6, 8)
    } else if (mood === "guessing" && side > 0) {
      const gy = up(body.m + 25); place.set(20, gy + s * 2.5, kind.front(20, gy) + 12); bend.set(x + 22, gy - 6, place.z * 0.62)
    } else { place.set(x + side * (15 + s), y - 28 + s, 13 + (mood === "sad" ? 5 : 0)); bend.set(x + side * 17, y - 3, 6) }
  }

  const setBand = () => {
    if (Math.abs(pushed - drawn) < 0.002) return
    drawn = pushed
    const p = cloth.geometry.getAttribute("position") as BufferAttribute, n = cloth.geometry.getAttribute("normal") as BufferAttribute
    const [low, high] = bandAt, out = 1 + Math.sin(pushed * Math.PI) * 0.08
    for (let i = 0; i < p.array.length; i++) {
      p.array[i] = MathUtils.lerp(low.position[i], high.position[i], pushed) * (i % 3 === 1 ? 1 : out)
      n.array[i] = MathUtils.lerp(low.normal[i], high.normal[i], pushed)
    }
    p.needsUpdate = n.needsUpdate = true
    cloth.geometry.boundingSphere = null
    const r = MathUtils.lerp(low.reach(KNOT), high.reach(KNOT), pushed) + 3
    knot.position.set(Math.cos(KNOT) * r, MathUtils.lerp(low.y, high.y, pushed), Math.sin(KNOT) * r)
  }

  const update = (dt: number, level = 0) => {
    dt = Math.min(dt, still ? 10 : 0.1)
    const toward = (now: number, goal: number, speed: number) => MathUtils.damp(now, goal, speed, dt)
    time += dt
    loud = level > loud ? toward(loud, level, 24) : toward(loud, level, 5)
    beat += dt * (0.9 + 0.35 * loud)

    // The pose of the mood
    let air = 0, hop = 0
    const slow = Math.sin(time * 2.6), wave = Math.sin(beat * Math.PI * 2)
    Object.assign(target, { y: 0, x: 0, nod: 0, lean: slow * 0.012, turn: 0, tall: 1 + slow * 0.016 })
    if (mood === "listening") { target.nod = 0.05 + (0.07 + 0.2 * loud) * (0.5 + 0.5 * wave); target.lean = 0.05 + 0.03 * Math.sin(beat * Math.PI); target.tall = 1 - (0.012 + 0.05 * loud) * (0.5 + 0.5 * wave) }
    if (mood === "guessing") { target.lean = still ? -0.06 : 0.075 * Math.sin(time * 1.5); target.turn = 0.16 * Math.sin(time * 0.9); target.nod = 0.06 }
    if (mood === "sad") { target.tall = 0.925 + slow * 0.008; target.nod = 0.15; target.lean = 0.04 }
    if (mood === "stealing") { target.nod = 0.1; target.turn = still ? 0 : 0.3 * Math.sin(time * 1.7); target.x = still ? 0 : 5 * Math.sin(time * 3.4); target.tall = 0.965 }
    if (mood === "happy" || mood === "winner") {
      hop = (time * (mood === "happy" ? 1.65 : 1.3)) % 1
      if (!still) { air = Math.max(0, Math.sin(((hop - 0.18) / 0.82) * Math.PI)); target.turn = mood === "winner" ? 0.35 * Math.sin(time * 2.05) : 0.12 * Math.sin(time * 5.2) }
      target.nod = -0.07; target.lean = still ? 0 : 0.05 * Math.sin(time * 5.2)
      target.tall = still ? 1 : air > 0 ? 1.03 : 1 - 0.13 * Math.sin((hop / 0.18) * Math.PI)
    }
    const quick = mood === "happy" || mood === "winner" ? 26 : 11
    for (const k of Object.keys(pose) as (keyof typeof pose)[]) pose[k] = toward(pose[k], target[k], quick)

    // A short wobble when the mood changes
    if (still) squash = 0
    else for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); squashSpeed += (-320 * squash - 15 * squashSpeed) * h; squash += squashSpeed * h }
    const tall = pose.tall + squash, wide = 1 / Math.sqrt(Math.max(0.5, tall))
    root.position.y = air * (mood === "winner" ? 24 : 30) * UNIT
    torso.scale.set(wide, tall, wide)
    torso.position.x = pose.x
    if (!feet.length) torso.position.y = hip + 7 + (still ? 0 : Math.sin(time * 1.9) * 4) // a ghost floats
    torso.rotation.set(pose.nod, pose.turn, pose.lean)
    root.rotation.y = pose.turn * 0.35
    feet.forEach((foot, i) => {
      const side = i ? 1 : -1, step = mood === "stealing" && !still ? Math.max(0, Math.sin(time * 6.8 + i * Math.PI)) : 0
      foot.position.y = step * 7; foot.rotation.x = air * 0.45 + step * 0.35; foot.rotation.z = -side * air * 0.25
    })

    // Blindfold, eyes, crown
    const free = mood === "happy" || mood === "winner"
    pushed = toward(pushed, free ? 1 : 0, 14); if (Math.abs(pushed - Number(free)) < 0.004) pushed = Number(free)
    setBand()
    if (crest) { const s = 1 - 0.27 * pushed; crest.scale.setScalar(s); crest.position.y = up(128) * (1 - s) }
    look = toward(look, free ? 1 : 0, 16); sneak = toward(sneak, mood === "stealing" ? 1 : 0, 16)
    const blinkAt = (time + phase * 3) % 3.6, blink = still || blinkAt > 0.16 ? 1 : Math.abs(blinkAt - 0.08) / 0.08 * 0.92 + 0.08
    open.visible = look > 0.03 && pushed > 0.5; open.scale.set(1, Math.max(0.05, look * blink), 1)
    sly.visible = sneak > 0.03; sly.scale.set(1, Math.max(0.05, sneak * blink), 1)
    crowned = toward(crowned, mood === "winner" ? 1 : 0, 9)
    crown.visible = crowned > 0.02; crown.scale.setScalar(Math.max(0.01, crowned)); crown.position.y = crownY + (1 - crowned) * 60
    mid.visible = crowned < 0.98; mid.scale.setScalar(Math.max(0.01, 1 - crowned))
    mid.rotation.set(-pose.nod * 0.8, 0, -pose.lean * 1.5 - squash * 1.2)

    // A tear that grows, runs down and falls
    tear.visible = mood === "sad"
    if (tear.visible) {
      const t = still ? 0.42 : (time * 0.45) % 1, grow = MathUtils.smoothstep(t, 0.02, 0.3), run = Math.max(0, t - 0.4) / 0.6
      const y = tearY - run * run * 60
      tear.position.set(tearX, y, kind.front(tearX, Math.max(y, hip + 14)) + 4 + run * 3); tear.scale.setScalar(Math.max(0.01, grow * (1 - MathUtils.smoothstep(t, 0.88, 1))))
    }

    for (const arm of arms) {
      reach(arm.side)
      const speed = free ? 20 : 13
      arm.at.set(toward(arm.at.x, place.x, speed), toward(arm.at.y, place.y - air * 4, speed), toward(arm.at.z, place.z, speed))
      arm.elbow.set(toward(arm.elbow.x, bend.x, speed), toward(arm.elbow.y, bend.y, speed), toward(arm.elbow.z, bend.z, speed))
      arm.hand.position.copy(arm.at)
      arm.hand.rotation.z = arm.side * (free ? -0.35 : mood === "stealing" ? -0.1 : 0.25)
      drawSleeve(arm.sleeve.geometry, arm.shoulder, arm.elbow, arm.at)
    }

    // The ends of the blindfold lag behind the head
    place.set(knot.position.x, 0, 0).applyEuler(torso.rotation); place.y = place.y * tall + air * 30 + pose.tall * 60
    const push = still || !knotWas.lengthSq() ? 0 : MathUtils.clamp((place.y - knotWas.y) / Math.max(dt, 1e-3) * 0.009 + (place.x - knotWas.x) / Math.max(dt, 1e-3) * 0.004, -1.6, 1.6)
    knotWas.copy(place)
    tails.forEach((tail, i) => {
      const goal = -push * (i ? 0.7 : 1) + (still ? 0 : Math.sin(time * 2.2 + i * 1.3) * 0.07)
      if (!still) for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); tail.speed += ((goal - tail.swing) * 130 - tail.speed * 9) * h; tail.swing += tail.speed * h }
      drawRibbon(tail.mesh.geometry, tail.angle, tail.bend, tail.swing, tail.length, i ? 0.9 : 0.55)
    })
  }

  const setMood = (next: JammerMood) => {
    if (next === mood && drawn >= 0) return
    mood = next
    squashSpeed -= 2.6
    mouth.geometry = face(MOUTHS[next], () => mouthShape(MOUTHS[next], traits.smile, kind.front, up(body.m)))
    if ((next === "happy" || next === "winner") && !open.children.length) mesh(face("eyes open", () => eyesShape(traits.eyes, "open", colour, kind.front, eyeY)), paint.gloss, open, false)
    if (next === "stealing" && !sly.children.length) mesh(face("eyes sly", () => eyesShape(traits.eyes, "sly", colour, bandReach, bandY)), paint.gloss, sly, false)
  }

  for (const arm of arms) { reach(arm.side); arm.at.copy(place); arm.elbow.copy(bend) }
  update(0)

  return {
    group, setMood, update,
    dispose() {
      if (!own.length) return
      own.forEach((thing) => thing.dispose()); own.length = 0
      group.removeFromParent(); group.clear()
      release()
    }
  }
}
