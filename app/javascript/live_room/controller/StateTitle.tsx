import { Children, useEffect, useRef, type CSSProperties, type ReactNode } from "react"

/** Long names get narrower letters before they get broken in two. */
export function longestWord(children: ReactNode): number {
  const text = Children.toArray(children).filter((c) => typeof c === "string" || typeof c === "number").join("")
  return Math.max(0, ...text.split(/[\s-]+/).map((w) => w.length))
}

export const fitOf = (longest: number) => (longest > 13 ? "narrow" : longest > 9 ? "slim" : undefined)

/**
 * The main heading of a game state. When the last state took the focused element away with it (a form that was sent, a
 * button that was tapped), focus moves here, so a screen reader or keyboard carries on from the new state.
 */
export function StateTitle({ children, className = "title-lg" }: { children: ReactNode; className?: string }) {
  const longest = longestWord(children)
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) ref.current?.focus({ preventScroll: true })
  }, [])
  return (
    <h1 ref={ref} tabIndex={-1} className={`state-title ${className}`} data-fit={fitOf(longest)} style={{ "--n": longest } as CSSProperties}>
      {children}
    </h1>
  )
}
