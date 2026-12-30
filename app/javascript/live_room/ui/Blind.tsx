import type { ReactNode } from "react"
import { Slats } from "./Slats"

type Props = { open: boolean; className?: string; children?: ReactNode }

/** Five slats over the children. The children are not rendered at all until it opens, so nothing can leak. */
export function Blind({ open, className = "", children }: Props) {
  return (
    <div className={`blind ${open ? "is-open" : ""} ${className}`}>
      <div className="blind-content">{open ? children : null}</div>
      <span className="blind-slats" aria-hidden="true">
        <Slats className="blind-slat" />
      </span>
    </div>
  )
}
