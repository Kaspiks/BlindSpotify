import { useEffect, useState } from "react"
import { useUiStore } from "../../../stores/uiStore"
import { Icon } from "../../../ui/Icon"

export function CopyButton({ text, label, className = "btn btn-quiet" }: { text: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = window.setTimeout(() => setCopied(false), 2_000)
    return () => window.clearTimeout(id)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      // No clipboard without HTTPS, for example on a home network.
      useUiStore.getState().pushToast(`Copy this link by hand: ${text}`)
    }
  }

  return (
    <button type="button" className={className} aria-label={copied ? "Copied" : label} data-copied={copied || undefined} onClick={() => void copy()}>
      <Icon name={copied ? "check" : "copy"} className="h-5 w-5" />
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  )
}
