import type { CSSProperties } from "react"
import { SLATS } from "./coverSlats"

/** The five slats themselves, for a parent that sets their size. */
export function Slats({ className = "" }: { className?: string }) {
  return (
    <>
      {SLATS.map((name, i) => (
        <span key={name} className={`slat ${className}`} style={{ "--i": i } as CSSProperties} />
      ))}
    </>
  )
}
