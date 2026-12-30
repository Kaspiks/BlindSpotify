import { type CSSProperties, useEffect, useState } from "react"
import { coverSlats } from "./coverSlats"

type Props = { url?: string | null; seed: string | number; className?: string; alt?: string }

/** A picture, or a blind drawn from the seed when there is none or it fails to load. */
export function Cover({ url, seed, className = "", alt = "" }: Props) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])

  return (
    <span className={`cover ${className}`}>
      <span className="cover-slats" aria-hidden="true">
        {coverSlats(seed).map(({ tone, height }, i) => (
          <span key={i} className="slat" style={{ "--h": height, "--tone": `var(--color-${tone})` } as CSSProperties} />
        ))}
      </span>
      {url && !failed ? <img src={url} alt={alt} onError={() => setFailed(true)} /> : null}
    </span>
  )
}
