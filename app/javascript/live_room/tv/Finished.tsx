import { useEffect, type CSSProperties } from "react"
import type { Player } from "../domain/types"
import { useSlatBurst } from "../fx"
import { SongCard } from "../ui"
import { isCardGame, type TvSession } from "./engine"
import { Jam } from "./Jam"
import { Name } from "./Name"
import { Fit, PRIMARY, QUIET, listNames } from "./parts"
import { placeRow } from "./row"
import type { SongCard as Song } from "./table"

/** The rest stand in front of the podium; more than this are counted instead. */
const MOST_IN_FRONT = 9
/** The middle one is the tallest. */
const PODIUMS = ["podium-1", "podium-2", "podium-3"] as const

/** The winner's cards under the podium, in rem. */
const WIDTH = 42
const CARD = 6.6

export function Finished({ session, backUrl, onAgain }: { session: TvSession; backUrl: string; onAgain: () => void }) {
  const { players } = session.room
  const cardGame = isCardGame(session)
  // Between players with as many cards, tokens decide.
  const purse = (p: Player) => (cardGame ? (session.tokens[p.id] ?? 0) : 0)
  const standings = [...players].sort((a, b) => b.score - a.score || purse(b) - purse(a))
  const same = (a: Player, b: Player) => a.score === b.score && purse(a) === purse(b)
  const placeOf = (p: Player) => standings.findIndex((x) => same(x, p)) + 1
  const winners = standings[0]?.score ? standings.filter((p) => same(p, standings[0]!)) : []

  // Without points there is nothing to stand on: everybody lines up in front.
  const podium = winners.length ? standings.slice(0, 3) : []
  const others = standings.slice(podium.length)
  const front = others.slice(0, MOST_IN_FRONT)
  const unseen = others.length - front.length

  const somebodyWon = winners.length > 0
  const burst = useSlatBurst()
  useEffect(() => {
    if (!somebodyWon) return
    const timers = [500, 1500, 2700].map((ms) => window.setTimeout(() => burst({ pieces: 30, from: "sides" }), ms))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [somebodyWon])

  const title =
    winners.length === 0
      ? `No ${cardGame ? "cards" : "points"} this time`
      : winners.length === 1
        ? `${winners[0]!.displayName} wins!`
        : `It's a tie: ${listNames(winners.map((p) => p.displayName))}`

  return (
    <main className="tv-finished" data-cards={cardGame || undefined}>
      <Fit as="h1" max={8.5} min={3} className="tv-finished-title" textClass={`hud-title ${winners.length ? "hud-bass" : ""}`}>
        {title}
      </Fit>

      {podium.length ? (
        <ol className="tv-podium" aria-label="Top three">
          {podium.map((p, i) => (
            <li key={p.id} data-spot={i + 1} data-place={placeOf(p)}>
              <Jam cast={PODIUMS[i]} active={winners.includes(p)} name={p.displayName} mood={winners.includes(p) ? "winner" : "happy"} />
              <div className="hud-panel tv-place">
                <span>{placeOf(p)}</span>
                <Name>{p.displayName}</Name>
                <b>{p.score}</b>
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {cardGame && winners[0] ? <WonCards name={winners[0].displayName} cards={session.timelines[winners[0].id] ?? []} /> : null}

      <ol className="tv-others" start={podium.length + 1} style={{ "--n": front.length + (unseen > 0 ? 1 : 0) } as CSSProperties} data-alone={!podium.length || undefined} aria-label="Everybody else">
        {front.map((p, i) => (
          <li key={p.id} style={{ "--i": i } as CSSProperties}>
            <Jam name={p.displayName} mood={podium.length ? "idle" : "sad"} />
            <div className="hud-panel tv-plate">
              <Name>{p.displayName}</Name>
              <b>{p.score}</b>
            </div>
          </li>
        ))}
        {unseen > 0 ? <li className="tv-unseen">and {unseen} more</li> : null}
      </ol>

      <div className="tv-actions" data-line>
        <button type="button" className={PRIMARY} autoFocus onClick={onAgain}>
          Play again
        </button>
        <a href={backUrl} className={QUIET}>
          Leave
        </a>
      </div>
    </main>
  )
}

function WonCards({ name, cards }: { name: string; cards: Song[] }) {
  const at = placeRow({ count: cards.length, width: WIDTH, card: CARD, gap: 0.6 })
  return (
    <section className="tv-won" aria-label={`${name}'s cards`}>
      <div className="tv-cards" data-tight={at.strip != null || undefined} style={{ "--strip": `${at.strip ?? CARD}rem` } as CSSProperties}>
        {cards.map((card, i) => (
          <div key={`${i} ${card.id}`} className="tv-card tv-dealt" style={{ "--x": `${at.cards[i]}rem`, "--i": i, zIndex: i + 1 } as CSSProperties}>
            <SongCard {...card} />
          </div>
        ))}
      </div>
    </section>
  )
}
