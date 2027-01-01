import { type CSSProperties, useState } from "react"
import { coverSlats } from "./coverSlats"

type Props = { url?: string | null; seed: string | number; className?: string; alt?: string }

/** A picture, or a blind drawn from the seed when there is none or it fails to load. The blind also fills the wait for it. */
export function Cover({ url, seed, className = "", alt = "" }: Props) {
  const [done, setDone] = useState<{ url: string; failed: boolean } | null>(null)
  const settled = done?.url === url ? done : null
  const show = url && !settled?.failed ? url : null

  return (
    <span className={`cover ${className}`} data-loading={(show && !settled) || undefined}>
      <span className="cover-slats" aria-hidden="true">
        {coverSlats(seed).map(({ tone, height }, i) => (
          <span key={i} className="slat" style={{ "--i": i, "--h": height, "--tone": `var(--color-${tone})` } as CSSProperties} />
        ))}
      </span>
      {show ? <img key={show} src={show} alt={alt} onLoad={() => setDone({ url: show, failed: false })} onError={() => setDone({ url: show, failed: true })} /> : null}
    </span>
  )
}
