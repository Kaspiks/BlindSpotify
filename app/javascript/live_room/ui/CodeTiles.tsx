/** The room code, one letter per tile. Set the size with a text-* class. */
export function CodeTiles({ code, className = "" }: { code: string; className?: string }) {
  return (
    <span className={`code-tiles ${className}`} role="img" aria-label={[...code].join(" ")}>
      {[...code].map((letter, i) => (
        <span key={i} aria-hidden="true">
          {letter}
        </span>
      ))}
    </span>
  )
}
