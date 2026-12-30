import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { buzz, useReducedMotion } from "../fx"
import { FIRST_YEAR } from "../tv/table"

/** Pixels per year on the ruler. */
const TICK = 16
const LAST_YEAR = new Date().getFullYear()
/** Where the ruler rests until the player touches it. */
const REST = 1990
const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i)
const DECADES = [1960, 1970, 1980, 1990, 2000, 2010, 2020]
const clamp = (year: number) => Math.min(LAST_YEAR, Math.max(FIRST_YEAR, year))

/**
 * A year on a long ruler. The ruler is an ordinary scroll area, so the phone itself gives it its throw and snap and it
 * never gets in the way of the page. The number can also be typed.
 */
export function YearDial({ year, onYear, label }: { year: number | null; onYear: (year: number | null) => void; label: string }) {
  const still = useReducedMotion()
  const ruler = useRef<HTMLDivElement>(null)
  const [typed, setTyped] = useState<string | null>(null)
  /** Set while the ruler moves because of us, so that its own scroll events do not answer back. */
  const goal = useRef<number | null>(REST)
  const seen = useRef(REST)
  const mouse = useRef<{ x: number; left: number } | null>(null)

  const settle = useRef(0)

  const turnTo = (to: number, smooth = true) => {
    goal.current = to
    const left = (to - FIRST_YEAR) * TICK
    ruler.current?.scrollTo({ left, behavior: smooth && !still ? "smooth" : "auto" })
    // The browser may drop a smooth scroll half way (a slow phone, a layout change): the needle must not contradict the number.
    clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      if (goal.current === to) ruler.current?.scrollTo({ left, behavior: "auto" })
    }, 600)
  }
  useEffect(() => {
    turnTo(year ?? REST, false)
    return () => clearTimeout(settle.current)
  }, [])

  const choose = (to: number, smooth = true) => {
    const next = clamp(to)
    seen.current = next
    setTyped(null)
    buzz("tap")
    onYear(next)
    turnTo(next, smooth)
  }

  const onScroll = () => {
    const at = clamp(FIRST_YEAR + Math.round((ruler.current?.scrollLeft ?? 0) / TICK))
    if (goal.current != null) {
      if (at === goal.current) goal.current = null
      return
    }
    if (at === seen.current) return
    seen.current = at
    setTyped(null)
    buzz("tap")
    onYear(at)
  }
  /** A finger on the ruler: from now on it is the player who moves it. */
  const grab = (e: PointerEvent<HTMLDivElement>) => {
    goal.current = null
    if (e.pointerType !== "mouse" || e.button > 0) return
    mouse.current = { x: e.clientX, left: e.currentTarget.scrollLeft }
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.dataset.held = ""
  }
  const letGo = (e: PointerEvent<HTMLDivElement>) => {
    if (!mouse.current) return
    mouse.current = null
    delete e.currentTarget.dataset.held
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const from = year ?? REST
    const to = { ArrowLeft: from - 1, ArrowDown: from - 1, ArrowRight: from + 1, ArrowUp: from + 1, PageDown: from - 10, PageUp: from + 10, Home: FIRST_YEAR, End: LAST_YEAR }[e.key]
    if (to == null) return
    e.preventDefault()
    choose(to, false)
  }

  return (
    <div className="year-dial">
      <label className="year-type">
        <span className="sr-only">{label}, type it</span>
        <input
          value={typed ?? year ?? ""}
          placeholder="Year"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={4}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const text = e.target.value.replace(/\D/g, "").slice(0, 4)
            setTyped(text)
            const n = Number(text)
            if (text.length === 4 && n >= FIRST_YEAR && n <= LAST_YEAR) {
              seen.current = n
              onYear(n)
              turnTo(n)
            } else onYear(null)
          }}
        />
      </label>
      <div className="year-window">
        <div
          ref={ruler}
          className="year-ruler"
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={FIRST_YEAR}
          aria-valuemax={LAST_YEAR}
          aria-valuenow={year ?? REST}
          aria-valuetext={year == null ? "No year yet" : String(year)}
          onKeyDown={onKeyDown}
          onScroll={onScroll}
          onPointerDown={grab}
          onPointerMove={(e) => {
            if (mouse.current) e.currentTarget.scrollLeft = mouse.current.left - (e.clientX - mouse.current.x)
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
        >
          <div className="year-ticks" aria-hidden="true">
            {YEARS.map((y) => (
              <span key={y} data-ten={y % 10 === 0 || undefined} data-five={y % 5 === 0 || undefined}>
                {y % 10 === 0 ? <b>{y}</b> : null}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="year-decades" role="group" aria-label="Jump to a decade">
        {DECADES.map((d) => (
          <button key={d} type="button" aria-label={`${String(d).slice(2)}s, ${d}`} aria-pressed={year != null && Math.floor(year / 10) * 10 === d} onClick={() => choose(Math.min(LAST_YEAR, d + 5))}>
            {String(d).slice(2)}s
          </button>
        ))}
      </div>
    </div>
  )
}
