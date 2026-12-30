import { m, useSpring } from "motion/react"
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react"
import { buzz, useReducedMotion } from "../fx"
import { describeSlot } from "../tv/table"
import { SongCard } from "../ui/SongCard"
import { Token } from "../ui/Token"
import { SPRING, clearOfEdge } from "./gestures"

export type RowCard = { year: number; title: string; artist: string }
/** Somebody's token in a gap. */
export type Mark = { slot: number; name: string }
export type RowHandle = { gapAt: (clientX: number, clientY: number) => number | null }

type Props = {
  cards: RowCard[]
  /** Whose cards, for screen readers. */
  label: string
  /** Where the hidden card lies. Its place is kept open. */
  slot?: number | null
  /** The hidden card can be dragged, and gaps tapped, to move it. */
  onSlot?: (slot: number) => void
  /** Written on the hidden card: whose choice it is. */
  tag?: string
  /** A gap can be chosen for a token. */
  onGap?: (slot: number) => void
  isFree?: (slot: number) => boolean
  chosen?: number | null
  marks?: Mark[]
  /** Title of the card that was just won. */
  fresh?: string
}

const GAP = 22
const PAD = 26
/** Dragging this close to the side scrolls the row. */
const SIDE = 60

/** A player's songs in order of year. Scrolls sideways when they do not fit. */
export const CardRow = forwardRef<RowHandle, Props>(function CardRow({ cards, label, slot = null, onSlot, tag, onGap, isFree, chosen, marks = [], fresh }, ref) {
  const still = useReducedMotion()
  const scroller = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const places = cards.length + (slot == null ? 0 : 1)
  const size = places > 3 ? 76 : 92
  const step = size + GAP
  const placeX = (place: number) => PAD + place * step
  /** The middle of a gap, seen from the left end of the row. */
  const gapX = (gap: number) => (slot != null && gap > slot ? placeX(gap + 1) : placeX(gap)) - GAP / 2
  const gaps = Array.from({ length: cards.length + 1 }, (_, g) => g).filter((g) => g !== slot)

  /** `set` springs there, `jump` is there at once. */
  const x = useSpring(placeX(slot ?? 0), SPRING)
  const settleAt = (to: number) => (still ? x.jump(to) : x.set(to))
  const drag = useRef<{ pointer: number; grab: number; frame: number } | null>(null)
  const latest = useRef({ slot, step, onSlot })
  latest.current = { slot, step, onSlot }

  useEffect(() => {
    if (slot != null && !drag.current) settleAt(placeX(slot))
  }, [slot, step, still, x])

  const show = (at: number, smooth: boolean) => {
    const el = scroller.current
    if (!el || !line.current) return
    const from = line.current.offsetLeft + at - PAD - el.scrollLeft
    if (from >= 0 && from + size + PAD * 2 <= el.clientWidth && smooth) return
    el.scrollTo({ left: line.current.offsetLeft + at + size / 2 - el.clientWidth / 2, behavior: smooth && !still ? "smooth" : "auto" })
  }
  const freshAt = fresh ? cards.findIndex((c) => c.title === fresh) : -1
  useLayoutEffect(() => {
    if (slot != null) show(placeX(slot), false)
    else if (freshAt >= 0) show(placeX(freshAt), false)
    // Only when the row appears; after that the player scrolls.
  }, [])

  useImperativeHandle(ref, () => ({
    gapAt(clientX, clientY) {
      const box = scroller.current?.getBoundingClientRect()
      const inner = line.current?.getBoundingClientRect()
      if (!box || !inner || clientY < box.top - 24 || clientY > box.bottom + 24) return null
      if (clientX < box.left + SIDE) scroller.current!.scrollLeft -= 7
      if (clientX > box.right - SIDE) scroller.current!.scrollLeft += 7
      const free = gaps.filter((g) => isFree?.(g) ?? true)
      return free.sort((a, b) => Math.abs(gapX(a) + inner.left - clientX) - Math.abs(gapX(b) + inner.left - clientX))[0] ?? null
    }
  }))

  /** Follows the finger, also while the row scrolls under it. */
  const follow = () => {
    const d = drag.current
    const el = scroller.current
    const inner = line.current?.getBoundingClientRect()
    if (!d || !el || !inner) return
    const box = el.getBoundingClientRect()
    if (d.pointer < box.left + SIDE) el.scrollLeft -= (box.left + SIDE - d.pointer) / 5
    if (d.pointer > box.right - SIDE) el.scrollLeft += (d.pointer - box.right + SIDE) / 5
    const at = Math.min(placeX(cards.length), Math.max(PAD, d.pointer - line.current!.getBoundingClientRect().left - d.grab))
    x.jump(at)
    const next = Math.round((at - PAD) / latest.current.step)
    if (next !== latest.current.slot) {
      latest.current.slot = next
      buzz("tap")
      latest.current.onSlot?.(next)
    }
    d.frame = requestAnimationFrame(follow)
  }
  const drop = () => {
    if (!drag.current) return
    cancelAnimationFrame(drag.current.frame)
    drag.current = null
    buzz("tap")
    settleAt(placeX(latest.current.slot ?? 0))
  }
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame ?? 0), [])

  const move = (to: number) => {
    if (to === slot || to < 0 || to > cards.length) return
    buzz("tap")
    onSlot?.(to)
    show(placeX(to), true)
  }
  const handles = onSlot && {
    role: "slider",
    tabIndex: 0,
    "aria-label": "Your place for the song",
    "aria-orientation": "horizontal" as const,
    "aria-valuemin": 0,
    "aria-valuemax": cards.length,
    "aria-valuenow": slot ?? 0,
    "aria-valuetext": describeSlot(cards, slot ?? 0),
    onKeyDown: (e: KeyboardEvent) => {
      const to = { ArrowLeft: slot! - 1, ArrowDown: slot! - 1, ArrowRight: slot! + 1, ArrowUp: slot! + 1, Home: 0, End: cards.length }[e.key]
      if (to == null) return
      e.preventDefault()
      move(to)
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!clearOfEdge(e) || e.button > 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { pointer: e.clientX, grab: e.clientX - line.current!.getBoundingClientRect().left - x.get(), frame: requestAnimationFrame(follow) }
    },
    onPointerMove: (e: PointerEvent) => {
      if (drag.current) drag.current.pointer = e.clientX
    },
    onPointerUp: drop,
    onPointerCancel: drop
  }

  return (
    <div className="row-scroll" ref={scroller} data-choose={onSlot || onGap ? "" : undefined} {...(onSlot || onGap ? {} : { tabIndex: 0, role: "group", "aria-label": label })}>
      <div className="row-line" ref={line} style={{ "--card-w": `${size}px`, width: Math.max(1, places) * step - GAP + PAD * 2 } as CSSProperties}>
        <ol aria-label={label}>
          {cards.map((card, i) => (
            <m.li key={`${card.year} ${card.title}`} className="row-card" initial={false} animate={{ x: placeX(slot != null && i >= slot ? i + 1 : i) }}>
              <SongCard size="s" {...card} state={i === freshAt ? "won" : "face"} />
            </m.li>
          ))}
        </ol>
        {!cards.length && slot == null ? <p className="row-none">No cards yet</p> : null}

        {gaps.map((g) => {
          const mark = marks.find((k) => k.slot === g)
          const free = isFree?.(g) ?? true
          const place = { left: gapX(g) } as CSSProperties
          const words = describeSlot(cards, g)
          if (mark) {
            return (
              <span key={g} className="row-gap row-mark" style={place}>
                <Token owner={mark.name} size={44} />
                <b>{mark.name}</b>
                <span className="sr-only"> says {words}</span>
              </span>
            )
          }
          if (!free || !(onSlot || onGap)) return null
          return (
            <button key={g} type="button" className="row-gap" style={place} aria-label={words} aria-pressed={onGap ? chosen === g : undefined} onClick={() => (onSlot ? move(g) : onGap?.(g))}>
              {chosen === g ? <Token size={44} /> : <i aria-hidden="true" />}
            </button>
          )
        })}

        {slot != null ? (
          <m.div className="row-held" style={{ x }} data-free={onSlot ? "" : undefined} {...handles}>
            <SongCard state="hidden" size="s" />
            {tag ? <b className="row-tag">{tag}</b> : null}
          </m.div>
        ) : null}
      </div>
    </div>
  )
})
