import type { ReactNode } from "react"
import { describePlay, type CardId } from "../tv/cards"
import type { PublicPlayer, PublicRound, TvIntent } from "../tv/protocol"
import { Icon } from "../ui/Icon"
import { Buddy, type Mood } from "./Buddy"
import { CardArt, cardTone } from "./CardArt"
import { StateTitle } from "./StateTitle"

export type Send = (intent: TvIntent) => void

export function Dock({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`dock ${className}`}>{children}</div>
}

/** What is going on, with the character it is about next to it. */
export function Say({ who, mood, children, className = "" }: { who?: PublicPlayer | null; mood: Mood; children: ReactNode; className?: string }) {
  return (
    <div className={`phone-say ${className}`}>
      <div className="phone-say-words">{children}</div>
      {who ? <Buddy player={who} mood={mood} className="phone-say-buddy" /> : null}
    </div>
  )
}

export function Plain({ title, text, children, who, mood = "idle" }: { title: string; text?: string; children?: ReactNode; who?: PublicPlayer; mood?: Mood }) {
  return (
    <>
      <Say who={who} mood={mood}>
        <StateTitle>{title}</StateTitle>
        {text ? <p className="body">{text}</p> : null}
      </Say>
      {children}
    </>
  )
}

/** The last action card a rival played on this song. */
export function LastPlay({ round, me, nameOf }: { round: PublicRound; me: PublicPlayer; nameOf: (id: string) => string }) {
  const play = round.plays.filter((p) => p.playerId !== me.id).at(-1)
  return play ? <PlayedCard card={play.card} play={`${nameOf(play.playerId)} played ${describePlay(play.card, play.stem, play.part, play.amount)}`} /> : null
}

/** Somebody else's card lands on your table. */
function PlayedCard({ play, card }: { play: string; card: CardId }) {
  return (
    <p key={play} className="played-card" role="status" data-stem={cardTone(card)}>
      <CardArt card={card} />
      <span>{play}</span>
    </p>
  )
}

/** The other players. The captain (who gets `send`) can remove somebody, for example a phone that left the party. */
export function EveryoneElse({ players, selfId, send, open }: { players: PublicPlayer[]; selfId: string; send?: Send; open?: boolean }) {
  const others = players.filter((p) => p.id !== selfId)
  if (!others.length) return open ? <p className="body phone-foot">Nobody else is here yet.</p> : null
  const list = (
    <ul className="others">
      {others.map((p) => (
        <li key={p.id} className="fx-enter" data-away={!p.online || undefined}>
          <Buddy player={p} mood="idle" className="row-buddy is-still" />
          <span className="min-w-0 flex-1 truncate font-bold">
            {p.name}
            {p.online ? "" : <span className="font-medium"> (away)</span>}
          </span>
          {send ? (
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => send({ kind: "remove_player", player_id: p.id })}>
              Remove<span className="sr-only"> {p.name}</span>
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  )
  if (open) {
    return (
      <section>
        <h2 className="title-sm mb-3">Also here</h2>
        {list}
      </section>
    )
  }
  return (
    <details className="phone-details">
      <summary>
        Players ({players.length})
        <Icon name="chevron-down" className="h-5 w-5" />
      </summary>
      {list}
    </details>
  )
}
