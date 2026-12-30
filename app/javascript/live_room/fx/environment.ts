import { useSyncExternalStore } from "react"

const query = () => window.matchMedia("(prefers-reduced-motion: reduce)")

function watchMotion(notify: () => void) {
  const q = query()
  q.addEventListener("change", notify)
  return () => q.removeEventListener("change", notify)
}

function watchVisibility(notify: () => void) {
  document.addEventListener("visibilitychange", notify)
  return () => document.removeEventListener("visibilitychange", notify)
}

export const useReducedMotion = () => useSyncExternalStore(watchMotion, () => query().matches, () => false)
export const usePageHidden = () => useSyncExternalStore(watchVisibility, () => document.hidden, () => false)
