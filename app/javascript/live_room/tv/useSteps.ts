import { useEffect, useState } from "react"

/** How many of `times` (ms) have passed since `on` became true. */
export function useSteps(on: boolean, times: readonly number[]): number {
  const [step, setStep] = useState(0)
  useEffect(() => {
    setStep(0)
    if (!on) return
    const timers = times.map((ms, i) => window.setTimeout(() => setStep(i + 1), ms))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [on])
  return on ? step : 0
}
