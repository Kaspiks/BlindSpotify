import { useEffect, useRef, useState } from "react"

/** Layers above the stage that move with the camera when it shakes. */
export const shaken = new Set<HTMLElement>()

/**
 * Whether the 3D stage runs on this screen, and a ref for the layer above it that should shake with the camera.
 * `supported` is null until the stage has drawn its first frame or given up.
 */
export function useStage() {
  const [supported, setSupported] = useState<boolean | null>(null)
  const shakeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = shakeRef.current
    if (!el) return
    shaken.add(el)
    return () => {
      shaken.delete(el)
    }
  })
  return { supported, shakeRef, onReady: () => setSupported(true), onFallback: () => setSupported(false) }
}
