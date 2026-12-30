import type { CSSProperties } from "react"

type Props = { value: number; max: number; label: string; className?: string }

export function SlatMeter({ value, max, label, className = "" }: Props) {
  const top = Math.max(1, max)
  const style = {
    "--segments": Math.min(24, Math.max(2, Math.round(top))),
    "--value": Math.min(1, Math.max(0, value / top))
  } as CSSProperties

  return (
    <div className={`meter ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={top} aria-valuenow={value} style={style}>
      <i />
    </div>
  )
}
