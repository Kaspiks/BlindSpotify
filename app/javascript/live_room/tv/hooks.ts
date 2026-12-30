import { useEffect, useState } from "react"

/** Whole seconds until `deadline` (this device's clock), or null when nothing is counting down. */
export function useSecondsLeft(deadline: number | null): number | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (deadline == null) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [deadline])
  return deadline == null ? null : Math.max(0, Math.ceil((deadline - now) / 1000))
}

/** Keeps the screen from going to sleep while the page is open (needs HTTPS or localhost). */
export function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let gone = false
    const request = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return
      try {
        lock = await navigator.wakeLock.request("screen")
        if (gone) void lock.release()
      } catch {
        /* refused, for example on low battery */
      }
    }
    void request()
    document.addEventListener("visibilitychange", request)
    return () => {
      gone = true
      document.removeEventListener("visibilitychange", request)
      void lock?.release()
    }
  }, [])
}
