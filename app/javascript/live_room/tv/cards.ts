/**
 * Action cards: things a player can do to the song while somebody is guessing. They follow audphyo's audio actions,
 * with stronger settings, because here everybody should notice. No sound or network code, so phones use it as well.
 */

/** Same names as SongServer::Audio::LAYERS on the server. */
export const STEMS = ["drums", "bass", "guitar", "melody", "vocals"] as const
export type Stem = (typeof STEMS)[number]

export const STEM_NAMES: Record<Stem, string> = {
  drums: "Drums",
  bass: "Bass",
  guitar: "Guitar",
  melody: "Keys",
  vocals: "Vocals"
}

/** What the cards have done to the song so far. */
export type Mix = {
  removed: Stem[]
  mutedParts?: string[]
  boost?: number
  /** This one up, the others down. */
  focus: Stem | null
  rate: number
  muffled: boolean
  quiet: boolean
  /** The drums are out until this moment (TV clock). */
  drumsBackAt: number | null
}

export const originalMix = (): Mix => ({
  removed: [],
  focus: null,
  rate: 1,
  muffled: false,
  quiet: false,
  drumsBackAt: null
})

export const DRUM_BREAK_MS = 15_000
const FAST = 1.3
const SLOW = 0.75

export type CardId =
  | "drums_only"
  | "bass_only"
  | "guitar_only"
  | "vocals_only"
  | "drums_boost"
  | "guitar_boost"
  | "keys_boost"
  | "remove_stem"
  | "instrumental"
  | "strip_down"
  | "drum_break"
  | "bass_overload"
  | "speed_up"
  | "slow_down"
  | "muffle"
  | "turn_down"
  | "add_stem"
  | "original_mix"
  | "drums_up"
  | "guitar_up"
  | "swap_song"

type CardInfo = {
  name: string
  text: string
  /** Tricks are for a rival's turn, helps for your own. */
  kind: "trick" | "help"
  /** Works only on songs split into stems. */
  needsStems: boolean
  /** The player says which stem. */
  picksStem?: boolean
  mixerOnly?: boolean
  solo?: Stem
  focus?: Stem
}

export const CARDS: Record<CardId, CardInfo> = {
  drums_only: soloCard("drums"),
  bass_only: soloCard("bass"),
  guitar_only: soloCard("guitar"),
  vocals_only: soloCard("vocals"),
  drums_boost: boostCard("drums"),
  guitar_boost: boostCard("guitar"),
  keys_boost: boostCard("melody"),
  remove_stem: { name: "Remove a stem", text: "Take one part out of the song.", kind: "trick", needsStems: true, picksStem: true },
  instrumental: { name: "Instrumental only", text: "Mute vocals and keys, including the Other stem.", kind: "trick", needsStems: true },
  strip_down: { name: "Strip it down", text: "Guitar and keys drop out.", kind: "trick", needsStems: true },
  drum_break: { name: "Drum break", text: "No drums for 15 seconds.", kind: "trick", needsStems: true },
  bass_overload: { name: "Bass overload", text: "All bass, hardly any song.", focus: "bass", kind: "trick", needsStems: true },
  speed_up: { name: "Speed up", text: "The song plays much faster.", kind: "trick", needsStems: false },
  slow_down: { name: "Slow down", text: "The song drags along.", kind: "trick", needsStems: false },
  muffle: { name: "Muffle", text: "As if from the room next door.", kind: "trick", needsStems: false },
  turn_down: { name: "Turn it down", text: "Everyone has to lean in.", kind: "trick", needsStems: false },
  add_stem: { name: "Add a stem", text: "Bring back a part someone took out.", kind: "help", needsStems: true, picksStem: true },
  original_mix: { name: "Original mix", text: "Undo everything done to the song.", kind: "help", needsStems: false },
  drums_up: { name: "Drums up front", text: "Hear the beat clearly.", focus: "drums", kind: "help", needsStems: true },
  guitar_up: { name: "Guitar up front", text: "Hear the riff clearly.", focus: "guitar", kind: "help", needsStems: true },
  swap_song: { name: "Swap the song", text: "Get a different song and a fresh clock.", kind: "help", needsStems: false }
}

function soloCard(solo: Stem): CardInfo {
  return { name: STEM_NAMES[solo] + " only", text: "Mute everything except " + STEM_NAMES[solo].toLowerCase() + ".",
    kind: "trick", needsStems: true, mixerOnly: true, solo }
}

function boostCard(focus: Stem): CardInfo {
  return { name: STEM_NAMES[focus] + " boost", text: "Turn up the " + STEM_NAMES[focus].toLowerCase() + " and lower the rest.",
    kind: "trick", needsStems: true, mixerOnly: true, focus }
}

/** Stem rounds offer the same actions to every player in a role. */
export const TRICKS = {
  Stems: ["remove_stem", "strip_down", "drum_break", "instrumental"],
  Solos: ["vocals_only", "drums_only", "bass_only", "guitar_only"],
  Boosts: ["drums_boost", "guitar_boost", "bass_overload", "keys_boost"],
  Effects: ["speed_up", "slow_down", "muffle", "turn_down"]
} satisfies Record<string, CardId[]>
const tricks: CardId[] = Object.values(TRICKS).flat()
const helps: CardId[] = ["original_mix", "add_stem"]
export const roleCards = (myTurn: boolean): readonly CardId[] => myTurn ? helps : tricks

export function adjustment(id: CardId) {
  if (id === "speed_up") return { label: "Speed", min: 105, max: 160, initial: 130 }
  if (id === "slow_down") return { label: "Speed", min: 60, max: 95, initial: 75 }
  if (CARDS[id].focus) return { label: "Level", min: 105, max: 200, initial: 160 }
  return null
}

export type HandCard = { id: CardId; used: boolean }

/** Two of each kind, so there is something to play on anybody's turn. */
const PER_KIND = 2

function draw(kind: CardInfo["kind"], not: CardId[], hasStems: boolean, random: () => number): CardId | null {
  const choices = (Object.keys(CARDS) as CardId[]).filter(
    (id) => !CARDS[id].mixerOnly && CARDS[id].kind === kind && (hasStems || !CARDS[id].needsStems) && !not.includes(id)
  )
  return choices[Math.floor(random() * choices.length)] ?? null
}

/** `leaveOut`: cards this game mode does not use. */
export function dealHand(hasStems: boolean, random: () => number, leaveOut: CardId[] = []): HandCard[] {
  const held: CardId[] = []
  for (const kind of ["trick", "help"] as const) {
    for (let i = 0; i < PER_KIND; i += 1) {
      const id = draw(kind, [...held, ...leaveOut], hasStems, random)
      if (id) held.push(id)
    }
  }
  return held.map((id) => ({ id, used: false }))
}

/** Swaps used cards for new ones of the same kind. */
export function refillHand(hand: HandCard[], hasStems: boolean, random: () => number, leaveOut: CardId[] = []): HandCard[] {
  const held = hand.map((c) => c.id)
  return hand.map((card) => {
    if (!card.used) return card
    const id = draw(CARDS[card.id].kind, [...held, ...leaveOut], hasStems, random)
    if (!id) return { ...card, used: false }
    held.push(id)
    return { id, used: false }
  })
}

/** What a card can be played on. Known to phones too, and says nothing about which song it is. */
export type Table = {
  mix: Mix
  /** Stems of the song now playing; empty when it is not split. */
  stems: Stem[]
  parts?: Partial<Record<Stem, string[]>>
}

const without = (stems: Stem[], gone: Stem[]) => stems.filter((s) => !gone.includes(s))

function audible({ mix, stems }: Table): Stem[] {
  return stems.filter((stem) => stemLevel(stem, mix) > 0)
}

export type StemChoice = { stem: Stem; part?: string }

export function choiceName({ stem, part }: StemChoice): string {
  if (!part) return STEM_NAMES[stem]
  if (part === "drums") return "Kit"
  if (part === "vocals") return "Lead"
  if (part === "backing_vocals") return "Backing"
  return part[0]!.toUpperCase() + part.slice(1)
}

/** A pick changes exactly one recording. Only presets can change a whole group. */
export function stemChoices(id: CardId, table: Table): StemChoice[] {
  if (!CARDS[id].picksStem) return []
  const adding = id === "add_stem"
  const heard = audible(table)
  const choices: StemChoice[] = []
  for (const stem of table.stems) {
    const off = !heard.includes(stem)
    const parts = table.parts?.[stem] ?? []
    const live = parts.filter((part) => !off && !table.mix.mutedParts?.includes(part))
    const last = !off && heard.length === 1
    if (!parts.length && (adding ? off : !off && !last)) choices.push({ stem })
    for (const part of parts) {
      if (adding ? !live.includes(part) : live.includes(part) && (!last || live.length > 1)) choices.push({ stem, part })
    }
  }
  return choices
}

const TAKES_OUT: Partial<Record<CardId, Stem[]>> = {
  instrumental: ["vocals", "melody"],
  strip_down: ["guitar", "melody"]
}

/** Why a card would do nothing right now, in words for the player, or null when it can be played. */
export function whyNot(id: CardId, table: Table, myTurn: boolean): string | null {
  const { mix, stems } = table
  const card = CARDS[id]
  if (card.kind === "trick" && myTurn) return "For a rival's turn"
  if (card.kind === "help" && !myTurn) return "For your turn"
  if (card.needsStems && !stems.length) return "Not for this song"
  if (card.picksStem) {
    if (stemChoices(id, table).length) return null
    return id === "add_stem" ? "Nothing is missing" : "Only one part left"
  }

  const goes = TAKES_OUT[id]
  if (goes) {
    const now = goes.filter((s) => stems.includes(s) && !mix.removed.includes(s))
    if (!now.length) return "Already gone"
    return without(audible(table), now).length ? null : "Only one part left"
  }
  if (card.solo) {
    const heard = audible(table)
    if (!heard.includes(card.solo)) return "That part is silent"
    return heard.length > 1 ? null : "Already solo"
  }
  const focus = card.focus
  if (focus) {
    if (!audible(table).includes(focus)) return `No ${STEM_NAMES[focus].toLowerCase()} right now`
    return mix.focus === focus ? "Already on" : null
  }
  switch (id) {
    case "drum_break":
      if (!audible(table).includes("drums")) return "No drums right now"
      return audible(table).length > 1 ? null : "Only one part left"
    case "speed_up":
      return mix.rate > 1 ? "Already fast" : null
    case "slow_down":
      return mix.rate < 1 ? "Already slow" : null
    case "muffle":
      return mix.muffled ? "Already muffled" : null
    case "turn_down":
      return mix.quiet ? "Already quiet" : null
    case "original_mix":
      return isOriginal(mix) ? "Nothing to undo" : null
    default:
      return null
  }
}

export function isOriginal(mix: Mix): boolean {
  return (
    !mix.mutedParts?.length &&
    !mix.removed.length && !mix.focus && mix.rate === 1 && !mix.muffled && !mix.quiet && mix.drumsBackAt == null
  )
}

/** The mix after a card that `whyNot` allows. `swap_song` starts the next song from the original mix. */
export function playOnMix(id: CardId, table: Table, picked: StemChoice | undefined, now: number, amount?: number): Mix {
  const { mix, stems } = table
  const { solo, focus } = CARDS[id]
  if (picked) {
    const { stem, part } = picked
    const parts = table.parts?.[stem] ?? []
    const muted = new Set(mix.mutedParts)
    if (id === "add_stem") {
      // Restoring just the lead after Instrumental must leave backing vocals off.
      if (!stemLevel(stem, mix)) parts.forEach((name) => muted.add(name))
      if (part) muted.delete(part)
      else parts.forEach((name) => muted.delete(name))
      return { ...mix, removed: without(mix.removed, [stem]), mutedParts: [...muted],
        drumsBackAt: stem === "drums" ? null : mix.drumsBackAt }
    }
    if (part) {
      muted.add(part)
      if (parts.some((name) => !muted.has(name))) return { ...mix, mutedParts: [...muted] }
    }
    return { ...mix, removed: [...mix.removed, stem] }
  }
  if (solo) return { ...mix, removed: without(stems, [solo]), focus: null, boost: undefined, drumsBackAt: null }
  const goes = TAKES_OUT[id]
  if (goes) return { ...mix, removed: [...new Set([...mix.removed, ...goes.filter((s) => stems.includes(s))])] }
  if (focus) return { ...mix, focus, boost: (amount ?? 160) / 100 }
  switch (id) {
    case "drum_break":
      return { ...mix, drumsBackAt: now + DRUM_BREAK_MS }
    case "speed_up":
    case "slow_down":
      return { ...mix, rate: amount == null ? (id === "speed_up" ? FAST : SLOW) : amount / 100 }
    case "muffle":
      return { ...mix, muffled: true }
    case "turn_down":
      return { ...mix, quiet: true }
    default:
      return originalMix()
  }
}

export function stemLevel(stem: Stem, mix: Mix): number {
  if (mix.removed.includes(stem) || (stem === "drums" && mix.drumsBackAt != null)) return 0
  if (!mix.focus) return 1
  return stem === mix.focus ? mix.boost ?? 1.6 : 0.3
}

export function partLevel(stem: Stem, part: string | undefined, mix: Mix): number {
  return part && mix.mutedParts?.includes(part) ? 0 : stemLevel(stem, mix)
}

export function describePlay(id: CardId, stem?: Stem, part?: string, amount?: number): string {
  const name = CARDS[id].name
  if (stem) return name + " · " + choiceName({ stem, part })
  return amount ? name + " · " + amount + "%" : name
}
