import { useLayoutEffect, useRef } from "react"

/** Width of the display face in percent and weight to try. The letters never get smaller, and narrow ones are thinner so they stay open. */
const STEPS = [
  [118, 850],
  [100, 850],
  [84, 800],
  [72, 750],
  [64, 700]
] as const

/** A player's name on one line. Long names get narrower letters, as far as they can be read from the sofa; then they end in dots. */
export function Name({ children, className = "" }: { children: string; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const text = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const span = el.current!
    const fit = () => {
      if (!text.current) return // the fonts may arrive after the name has left the screen
      for (const [width, weight] of STEPS) {
        text.current.style.fontStretch = `${width}%`
        text.current.style.fontWeight = `${weight}`
        // Strictly smaller: a part of a pixel too much already brings the dots.
        if (text.current.offsetWidth < span.clientWidth) return
      }
    }
    // The space for a name changes when players join or the window does.
    const observer = new ResizeObserver(fit)
    observer.observe(span)
    void document.fonts.ready.then(fit)
    return () => observer.disconnect()
  }, [children])

  return (
    <span ref={el} className={`tv-name ${className}`}>
      <span ref={text}>{children}</span>
    </span>
  )
}
