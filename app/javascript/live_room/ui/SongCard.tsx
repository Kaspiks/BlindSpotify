import type { CSSProperties } from "react"
import { Cover } from "./Cover"
import { SLATS } from "./coverSlats"
import { Icon } from "./Icon"

type Look = { size?: "s" | "m" | "l"; className?: string }
type Song = { year: number; title: string; artist: string; artworkUrl?: string | null }
export type SongCardProps = Look & (({ state?: "face" | "won" | "lost" } & Song) | ({ state: "hidden" } & Partial<Song>))

/** Songs of one decade have the same frame. Neighbouring decades never look alike. */
export const decadeTone = (year: number) => SLATS[((Math.floor(year / 10) % 5) + 5) % 5]!

/**
 * A song as a card to collect. A hidden card shows its back and puts nothing about the song in the page, whatever it is given.
 * When `state` goes from "hidden" to another one, the card turns over. The class `is-turned` shows the back of any card.
 */
export function SongCard(props: SongCardProps) {
  const { size = "m", className = "" } = props
  const song = props.state === "hidden" ? undefined : props
  const style = song && ({ "--tone": `var(--color-${decadeTone(song.year)})` } as CSSProperties)

  return (
    <div className={`song-card song-card-${size} ${song ? `is-${song.state ?? "face"}` : "is-hidden"} ${className}`} style={style}>
      <div className="song-card-turn">
        <div className="song-card-back" aria-hidden={song ? true : undefined}>
          {song ? null : <span className="sr-only">Hidden song</span>}
          <span className="song-card-slats" aria-hidden="true">
            {SLATS.map((tone) => <span key={tone} style={{ "--tone": `var(--color-${tone})` } as CSSProperties} />)}
          </span>
          <b className="song-card-ask" aria-hidden="true">?</b>
        </div>
        {song ? (
          <div className="song-card-face">
            <b className="song-card-year">{song.year}</b>
            <Cover url={song.artworkUrl} seed={`${song.title} ${song.artist}`} className="song-card-art" />
            <div className="song-card-words">
              <span className="song-card-title">{song.title}</span>
              <span className="song-card-artist">{song.artist}</span>
            </div>
          </div>
        ) : null}
      </div>
      {song?.state === "won" ? <span className="song-card-badge"><Icon name="check" />Won</span> : null}
      {song?.state === "lost" ? <span className="song-card-badge"><Icon name="x" />Lost</span> : null}
    </div>
  )
}
