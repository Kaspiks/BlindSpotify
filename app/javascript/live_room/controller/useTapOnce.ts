import { useEffect, useState } from "react"

/** Disables a button after a tap, and enables it again if the TV has not answered. */
export function useTapOnce(): [boolean, (action: () => void) => void] {
  const [sent, setSent] = useState(false)
  useEffect(() => {
    if (!sent) return
    const id = window.setTimeout(() => setSent(false), 3_000)
    return () => window.clearTimeout(id)
  }, [sent])
  return [
    sent,
    (action) => {
      if (sent) return
      setSent(true)
      action()
    }
  ]
}
