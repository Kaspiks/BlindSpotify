import { useEffect, type RefObject } from "react"

/**
 * Arrow keys of a TV remote or keyboard: left and right inside a line of buttons, up and down between lines.
 * A line is any element with data-line. OK or Enter presses the button, as always.
 */
export function useRemote(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const [across, down] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0]
      if (!root.current || (!across && !down)) return
      const lines = [...root.current.querySelectorAll<HTMLElement>("[data-line]")]
        .map((line) => [...line.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]")])
        .filter((line) => line.length)
      const row = lines.findIndex((line) => line.includes(document.activeElement as HTMLElement))
      const next =
        row < 0
          ? lines.at(-1)?.[0]
          : across
            ? lines[row]![lines[row]!.indexOf(document.activeElement as HTMLElement) + across]
            : // The chosen one of a line is the natural place to arrive.
              (lines[row + down]?.find((b) => b.getAttribute("aria-pressed") === "true") ?? lines[row + down]?.[0])
      e.preventDefault()
      next?.focus()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [root])
}
