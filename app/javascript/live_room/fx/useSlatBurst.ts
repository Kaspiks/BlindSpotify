import { useCallback, useEffect, useRef } from "react"
// @ts-expect-error plain JavaScript, shared with the Rails pages
import { slatBurst } from "../../controllers/fx/slat_burst.js"

export type BurstOptions = { pieces?: number; from?: "sides" | "bottom" }

/** Throws slats across the screen for a win. Stops if the screen changes. */
export function useSlatBurst(): (options?: BurstOptions) => void {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  return useCallback((options) => {
    stop.current = slatBurst(options) as () => void
  }, [])
}
