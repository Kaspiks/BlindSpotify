import { m, useDragControls } from "motion/react"
import type { PublicPlayer } from "../tv/protocol"
import { Buddy } from "./Buddy"
import { useTapOnce } from "./useTapOnce"

/** How far a swipe goes before it counts. It counts at once, without letting go: the first one wins. */
const SWIPE = 56

/** A key as big as the screen allows. Tap it or swipe across it, whichever comes first. */
export function StealKey({ me, onSteal }: { me?: PublicPlayer; onSteal: () => void }) {
  const [sent, once] = useTapOnce()
  const controls = useDragControls()
  return (
    <button type="button" className="steal-target" disabled={sent} aria-busy={sent} onPointerDown={(e) => controls.start(e)} onClick={() => once(onSteal)}>
      {me ? <Buddy player={me} mood="stealing" className="steal-buddy" /> : null}
      <m.span
        className="steal-slide"
        drag
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
        dragElastic={0.35}
        onDrag={(_, { offset }) => {
          if (Math.hypot(offset.x, offset.y) > SWIPE) once(onSteal)
        }}
      >
        <span className="steal-face">
          <span className="steal-word">{sent ? "Sent" : "Steal"}</span>
          <small>Tap or swipe. First one gets a guess</small>
        </span>
      </m.span>
    </button>
  )
}
