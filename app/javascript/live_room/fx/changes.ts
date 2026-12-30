import { useEffect, useRef, useState } from "react"

/** Runs `onChange` when `phase` becomes something else, but not for the value the screen opened with. */
export function usePhaseChange<T>(phase: T, onChange: (previous: T, next: T) => void) {
  const last = useRef(phase)
  const handler = useRef(onChange)
  handler.current = onChange

  useEffect(() => {
    const previous = last.current
    if (Object.is(previous, phase)) return
    last.current = phase
    handler.current(previous, phase)
  }, [phase])
}

/** Ids that turned up after the first render, such as players who just joined. */
export function useArrivals(ids: readonly string[]): ReadonlySet<string> {
  const [known] = useState(() => new Set(ids))
  const [fresh] = useState(() => new Set<string>())
  for (const id of ids) {
    if (known.has(id)) continue
    known.add(id)
    fresh.add(id)
  }
  return fresh
}
