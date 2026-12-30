import { LazyMotion, MotionConfig, domMax, m, useDragControls, type Transition } from "motion/react"
import { useCallback, useEffect, useRef, type ReactNode } from "react"

/** Everything on the phone that is dragged or springs. Use `m` inside, not `motion`: that keeps the bundle small. */
export function Springs({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user" transition={SPRING}>
        {children}
      </MotionConfig>
    </LazyMotion>
  )
}

export const SPRING = { type: "spring", stiffness: 520, damping: 34, mass: 0.8 } satisfies Transition

/** Android's back gesture starts here, so nothing of ours does. */
const EDGE = 24
export const clearOfEdge = (e: { clientX: number }) => e.clientX >= EDGE && e.clientX <= window.innerWidth - EDGE

/** Calls `fn` at most once per `ms`, and always with the last value. */
export function useThrottled<T>(fn: (value: T) => void, ms: number): (value: T) => void {
  const latest = useRef(fn)
  latest.current = fn
  const state = useRef<{ timer: number; last: number; value: T | null }>({ timer: 0, last: 0, value: null })
  useEffect(() => () => window.clearTimeout(state.current.timer), [])
  return useCallback(
    (value: T) => {
      const s = state.current
      s.value = value
      window.clearTimeout(s.timer)
      const send = () => {
        s.last = Date.now()
        latest.current(s.value as T)
      }
      const wait = ms - (Date.now() - s.last)
      if (wait <= 0) send()
      else s.timer = window.setTimeout(send, wait)
    },
    [ms]
  )
}

/** A panel at the bottom of the phone. Drag its grip down, or tap it, to put it away. */
export function Sheet({ onClose, closeLabel, className = "", children }: { onClose: () => void; closeLabel: string; className?: string; children: ReactNode }) {
  const controls = useDragControls()
  const dragged = useRef(false)
  return (
    <m.div
      className={`dock sheet ${className}`}
      initial={{ y: "60%" }}
      animate={{ y: 0 }}
      drag="y"
      dragListener={false}
      dragControls={controls}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.04, bottom: 0.95 }}
      onDragStart={() => (dragged.current = true)}
      onDragEnd={(_, { offset, velocity }) => {
        if (offset.y > 64 || (velocity.y > 450 && offset.y > 12)) onClose()
      }}
    >
      <button
        type="button"
        className="sheet-grip"
        aria-label={closeLabel}
        onPointerDown={(e) => {
          dragged.current = false
          controls.start(e)
        }}
        onClick={(e) => {
          if (!dragged.current || e.detail === 0) onClose()
        }}
      />
      {children}
    </m.div>
  )
}
