import { Slats } from "./Slats"

export function SlatLoader({ label, className = "" }: { label: string; className?: string }) {
  return (
    <span className={`slat-loader ${className}`} role="status">
      <span className="slats" aria-hidden="true">
        <Slats className="fx-turn-loop" />
      </span>
      <span>{label}</span>
    </span>
  )
}
