import type { CSSProperties, ReactNode } from "react"
import type { CardId, Stem } from "../tv/cards"
import { SLATS } from "../ui/coverSlats"

/** Each card belongs to the part of the song it plays with, which gives it its colour. */
const TONE: Record<CardId, Stem> = {
  drums_only: "drums",
  bass_only: "bass",
  guitar_only: "guitar",
  vocals_only: "vocals",
  drums_boost: "drums",
  guitar_boost: "guitar",
  keys_boost: "melody",
  remove_stem: "drums",
  instrumental: "vocals",
  strip_down: "melody",
  drum_break: "drums",
  bass_overload: "bass",
  speed_up: "guitar",
  slow_down: "melody",
  muffle: "vocals",
  turn_down: "bass",
  add_stem: "guitar",
  original_mix: "melody",
  drums_up: "drums",
  guitar_up: "guitar",
  swap_song: "vocals"
}
export const cardTone = (card: CardId) => TONE[card]

const INK = "#0e2226"
const tone = "var(--stem)"
const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round" } as const
const thin = { ...line, strokeWidth: 3 } as const

const Slat = ({ s, y, x = 22, w = 70, t, dead }: { s: Stem; y: number; x?: number; w?: number; t?: string; dead?: boolean }) => (
  <rect x={x} y={y} width={w} height={11} rx={2} fill={dead ? "#5d7478" : `var(--color-${s})`} transform={t} {...thin} />
)
const rows = (except: Stem | null = null) => SLATS.map((s, i) => (s === except ? null : <Slat key={s} s={s} y={10 + i * 14} />))
const Drum = () => (
  <g {...line}>
    <path d="M26 42v26c0 8 15 14 34 14s34-6 34-14V42" fill={tone} />
    <path d="M26 52l17 25M60 56L43 77M60 56l17 21M94 52L77 77" fill="none" strokeWidth={3} />
    <ellipse cx={60} cy={42} rx={34} ry={12} fill="#fff" />
  </g>
)

/** Drawings, 120 by 90. Thick ink outline, flat toy colours, so they still read on a small phone. */
function drawing(card: CardId, stem?: Stem): ReactNode {
  switch (card) {
    case "vocals_only":
    case "drums_only":
    case "guitar_only":
    case "bass_only":
      return SLATS.map((s, i) => <Slat key={s} s={s} y={10 + i * 14} dead={cardTone(card) !== s} />)
    case "keys_boost":
      return (
        <g {...line}>
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={12 + i * 19} y={27} width={19} height={52} fill="white" />)}
          {[1, 2, 4].map((i) => <rect key={i} x={6 + i * 19} y={27} width={11} height={30} fill={INK} />)}
          <path d="M60 22V2M50 12L60 2L70 12" stroke="white" />
        </g>
      )
    case "remove_stem": {
      const s = stem ?? "bass"
      const y = 10 + SLATS.indexOf(s) * 14
      return (
        <>
          {rows(s)}
          <rect x={22} y={y} width={70} height={11} fill={INK} />
          <Slat s={s} y={y} x={46} t={`rotate(-13 100 ${y})`} />
          <path d={`M30 ${y + 6}h9M44 ${y + 6}h5`} {...thin} stroke="#fff" />
        </>
      )
    }
    case "add_stem": {
      const s = stem ?? "guitar"
      const y = 10 + SLATS.indexOf(s) * 14
      return (
        <>
          {rows(s)}
          <rect x={22} y={y} width={70} height={11} fill={INK} />
          <Slat s={s} y={y} x={34} t={`rotate(5 34 ${y})`} />
          <path d="M97 24v18M88 33h18" {...line} strokeWidth={13} />
          <path d="M97 24v18M88 33h18" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
        </>
      )
    }
    case "original_mix":
      return (
        <>
          {rows()}
          <path d="M92 8l5 14 14 5-14 5-5 14-5-14-14-5 14-5z" fill="#fff" {...line} />
        </>
      )
    case "strip_down":
      return (
        <>
          <Slat s="drums" y={10} />
          <Slat s="bass" y={25} />
          <Slat s="vocals" y={52} x={8} w={48} t="rotate(24 32 58)" dead />
          <Slat s="melody" y={62} x={40} w={50} t="rotate(-9 64 66)" />
          <Slat s="guitar" y={50} x={70} w={44} t="rotate(-38 92 56)" />
        </>
      )
    case "instrumental":
      return (
        <g transform="rotate(24 60 45)">
          <path d="M51 48h18l-4 36H55z" fill={INK} {...line} />
          <rect x={46} y={42} width={28} height={9} rx={2} fill="#fff" {...line} />
          <circle cx={60} cy={26} r={19} fill={tone} {...line} />
          <path d="M44 16l31 21M76 16L45 37" stroke={INK} strokeWidth={14} strokeLinecap="round" />
          <path d="M44 16l31 21M76 16L45 37" stroke="#fff" strokeWidth={7} strokeLinecap="round" />
        </g>
      )
    case "drum_break":
      return (
        <>
          <Drum />
          <path d="M66 4L46 40h13l-7 34 27-44H65l12-26z" fill="#ffc52e" {...line} />
        </>
      )
    case "drums_boost":
    case "drums_up":
      return (
        <>
          <Drum />
          <path d="M16 8l36 30M104 8L68 38" stroke={INK} strokeWidth={11} strokeLinecap="round" />
          <path d="M16 8l36 30M104 8L68 38" stroke="#fff" strokeWidth={4.5} strokeLinecap="round" />
          <path d="M60 8v12M42 6l4 9M78 6l-4 9" {...line} />
        </>
      )
    case "bass_overload":
      return (
        <>
          <path d="M60 0l10 14 17-8 1 17 20-2-8 17 18 9-17 10 9 17-20-2-1 17-17-7-12 13-11-13-17 7-1-17-20 2 9-17L3 47l18-9-9-17 20 2 1-17 17 8z" fill="#fff" {...line} />
          <circle cx={60} cy={46} r={27} fill={tone} {...line} />
          <circle cx={60} cy={46} r={14} fill={INK} />
          <circle cx={56} cy={42} r={4} fill="#fff" />
        </>
      )
    case "guitar_boost":
    case "guitar_up":
      return (
        <g transform="rotate(-32 60 45)" {...line}>
          <rect x={62} y={40} width={50} height={9} rx={1} fill="#fff" />
          <path d="M108 35h13l-3 19h-10z" fill={tone} />
          <path d="M6 45c0-16 12-24 24-20 7 2 9 7 17 5 9-2 15-10 21-5 5 5-4 11-4 20s9 15 4 20c-6 5-12-3-21-5-8-2-10 3-17 5C18 69 6 61 6 45z" fill={tone} />
          <path d="M34 34v21M46 34v21" strokeWidth={5} />
          <circle cx={21} cy={45} r={3.5} fill="#fff" strokeWidth={3} />
        </g>
      )
    case "speed_up":
      return (
        <>
          <path d="M4 26h22M0 45h18M4 64h22" {...line} strokeWidth={5} />
          {[24, 50, 76].map((x, i) => (
            <path key={x} d={`M${x} 12h18l22 33-22 33H${x}l20-33z`} fill={i === 2 ? "#fff" : tone} {...line} />
          ))}
        </>
      )
    case "slow_down":
      return (
        <g {...line}>
          <path d="M8 78h92c8 0 12-6 10-14l-5-22c-1-6-10-6-11 0l-3 16H26z" fill="#fff" />
          <path d="M97 40l-6-18M104 40l5-18" fill="none" />
          <circle cx={91} cy={20} r={3} fill={INK} />
          <circle cx={109} cy={20} r={3} fill={INK} />
          <circle cx={48} cy={42} r={29} fill={tone} />
          <path d="M48 42c0-6 9-5 9 2s-9 13-17 8-9-21 2-27 26 1 28 14" fill="none" />
        </g>
      )
    case "muffle":
      return (
        <g {...line}>
          <path d="M36 88V6h48v82" fill="#fff" />
          <circle cx={60} cy={20} r={7} fill={INK} />
          <circle cx={60} cy={62} r={19} fill="#6d8488" />
          <path d="M8 34c14 6 90 6 104 0 8-3 12 5 8 11-4 7-4 13 0 20 4 6 0 14-8 11-14-6-90-6-104 0-8 3-12-5-8-11 4-7 4-13 0-20-4-6 0-14 8-11z" fill={tone} />
          <path d="M22 50c12 5 18 5 28 2M70 60c10 4 18 3 26 0M42 65c5 1 9 1 13 0" fill="none" strokeWidth={3} />
        </g>
      )
    case "turn_down":
      return (
        <>
          <g {...line} strokeWidth={6}>
            <path d="M25 72l-9 6" stroke="#fff" />
            <path d="M18 50H7" stroke="#fff" />
            <path d="M25 27l-9-7M43 12l-4-9M77 12l4-9M95 27l9-7M102 50h11M95 72l9 6" />
          </g>
          <circle cx={60} cy={50} r={33} fill={INK} />
          <circle cx={60} cy={47} r={29} fill={tone} {...line} />
          <path d="M54 51L38 60" {...line} strokeWidth={9} />
        </>
      )
    case "swap_song":
      return (
        <g {...line}>
          <g transform="rotate(-14 40 45)">
            <rect x={20} y={14} width={38} height={56} rx={3} fill="#6d8488" />
            <path d="M29 28h20M29 40h20" stroke="#fff" />
          </g>
          <g transform="rotate(12 80 45)">
            <rect x={60} y={16} width={40} height={58} rx={3} fill={tone} />
            <path d="M80 30l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#fff" />
          </g>
          <path d="M38 8c12-8 34-8 44 0M82 8l-1-9M82 8l-9 1M82 84c-12 7-32 7-44-1M38 83l1 9M38 83l9-1" fill="none" />
        </g>
      )
  }
}

export function CardArt({ card, stem }: { card: CardId; stem?: Stem }) {
  return (
    <span className="card-art" aria-hidden="true">
      <span className="card-art-light" />
      <svg viewBox="-6 -8 132 106" fill="none" focusable="false">
        {drawing(card, stem)}
      </svg>
    </span>
  )
}

/** The front of a card: what a collectible card shows. Used in the hand, in the slam and next to "Ben played Muffle". */
export function CardFront({ card, stem, name, text, state }: { card: CardId; stem?: Stem; name: string; text?: string; state?: string | null }) {
  return (
    <span className="card-front" data-stem={cardTone(card)}>
      <CardArt card={card} stem={stem} />
      <span className="play-card-name">{name}</span>
      {text ? <span className="play-card-text">{text}</span> : null}
      {state ? <span className="play-card-state">{state}</span> : null}
    </span>
  )
}

/** The back: a shut blind. */
export function CardBack({ children }: { children?: ReactNode }) {
  return (
    <span className="card-back">
      <span className="card-back-slats" aria-hidden="true">
        {SLATS.map((s, i) => (
          <span key={s} data-stem={s} style={{ "--i": i } as CSSProperties} />
        ))}
      </span>
      {children}
    </span>
  )
}
