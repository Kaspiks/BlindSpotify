import type { CSSProperties } from "react"
import { jammerTraits } from "../../controllers/fx/jammer.js"
import { Jammer } from "./Jammer"

type Props = {
  /** Written next to the coin. Leave it out for a single coin. */
  count?: number
  /** Height of the coin: a number of pixels or any CSS length. The default is 3em, so it also follows the text. */
  size?: number | string
  /** A player's displayName: the coin takes the colour of their Jammer and shows it. Write the name near it. */
  owner?: string
  className?: string
}

// Slats of the logo, inside the coin
const MARK = ["M30 27H70V33.4H30Z", "M24 37H76V43.4H24Z", "M22 47H78V53.4H22Z", "M23 65 77 56.5V62L23 70.5Z", "M31 72.6H69V79H31Z"]

/** The coin players win and spend. */
export function Token({ count, size, owner, className = "" }: Props) {
  const tint = owner ? jammerTraits(owner).colour : undefined
  const style = {
    ...(size != null && { "--token": typeof size === "number" ? `${size}px` : size }),
    ...(tint && { "--coin": tint.c, "--coin-light": tint.l, "--coin-dark": tint.k })
  } as CSSProperties
  const words = `${owner ? `${owner}: ` : ""}${count ?? 1} ${(count ?? 1) === 1 ? "token" : "tokens"}`

  return (
    <span className={`token ${owner ? "is-owned" : ""} ${count === 0 ? "is-empty" : ""} ${className}`} style={style}>
      <span className="sr-only">{words}</span>
      <span className="token-coin" aria-hidden="true">
        <svg viewBox="0 0 100 110" focusable="false">
          <path className="token-side" d="M4 50v9a46 46 0 0 0 92 0v-9z" />
          <path className="token-notch" d="M16 84.5v2.5M29 93.5v3M43 98.5v3M57 98.5v3M71 93.5v3M84 84.5v2.5" />
          <circle className="token-face" cx="50" cy="50" r="46" />
          <path className="token-shine" d="M12 50a38 38 0 0 1 38-38" />
          <circle className="token-well" cx="50" cy="50" r="33.5" />
          <path className="token-lip" d="M26.3 73.7a33.5 33.5 0 0 0 47.4-47.4" />
          {owner ? null : (
            <>
              <path className="token-mark-light" d={MARK.join("")} transform="translate(50 52) scale(.72) translate(-50 -51)" />
              <path className="token-mark" d={MARK.join("")} transform="translate(50 50) scale(.72) translate(-50 -53)" />
            </>
          )}
        </svg>
        {owner ? <Jammer seed={owner} className="is-still token-owner" /> : null}
      </span>
      {count != null ? <b className="token-count" aria-hidden="true">{count}</b> : null}
    </span>
  )
}
