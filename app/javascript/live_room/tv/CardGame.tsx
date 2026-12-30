import { useEffect, useRef, type CSSProperties } from "react"
import type { Player, Round } from "../domain/types"
import { sfx, stageHit, usePhaseChange } from "../fx"
import { SongCard, Token } from "../ui"
import { songCard, type TvSession } from "./engine"
import { SongAlert, type SongTrouble } from "./Guessing"
import { Jam } from "./Jam"
import { Name } from "./Name"
import { Fit, PRIMARY, QUIET, nameOf } from "./parts"
import { PlayedCards } from "./PlayedCards"
import { Rivals } from "./Rivals"
import { placeRow } from "./row"
import { describePick, describeSlot, type Outcome, type SongCard as Song } from "./table"
import type { TvPhase } from "./TvScreen"
import { useBounce, type Levels } from "./useLevels"
import { useSteps } from "./useSteps"
import { YearDial } from "./YearDial"
import { YearPicks, picksWidth } from "./YearPicks"

/** The row of cards, in rem. Few cards are large; they shrink to the smallest size as the row fills, and only then overlap. */
const WIDTH = 76
const CARD = { largest: 12, smallest: 10.8, reveal: 11.4 }
const GAP = 0.9
const cardSize = (places: number, largest: number) => Math.min(largest, Math.max(CARD.smallest, (WIDTH + GAP) / places - GAP))

/** After the blind blasts open: the card turns over, the verdict falls, the card goes to its new place. */
const STEPS = [600, 1200, 2000] as const
/** When the card has reached the row it belongs to; the counts in the roster wait for it. */
export const CARD_HOME_MS = STEPS[2]

type Props = {
  session: TvSession
  phase: TvPhase
  trouble: SongTrouble
  levels: Levels
  playing: boolean
  winnerNext: boolean
  onNext: () => void
  onFinish: () => void
}

/** A short playlist may give somebody the same song twice. */
const keyOf = (cards: Song[], i: number) => `${cards[i]!.id}.${cards.slice(0, i).filter((c) => c.id === cards[i]!.id).length}`

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** Players from the one after `id` on, in the order they play. */
function after(id: string, order: string[], players: Player[]): Player[] {
  const at = order.indexOf(id)
  return [...order.slice(at + 1), ...order.slice(0, Math.max(0, at))].flatMap((x) => players.find((p) => p.id === x) ?? [])
}

/**
 * A round of Timeline or Name the year, from the first note to the row the card ends up in. It is one component for all phases
 * because it is one card: it hovers, is put down, turns over and moves on, and never leaves the page in between.
 */
export function CardGame({ session, phase, trouble, levels, playing, winnerNext, onNext, onFinish }: Props) {
  const { game, mode, target, timelines, tokens, table, plays } = session
  const players = session.room.players
  const round = game.currentRound!
  const ownerId = round.activePlayerId
  const owner = nameOf(players, ownerId)
  const timeline = mode === "timeline"
  const revealed = phase === "reveal"
  const challenge = phase === "steal"
  const outcome = revealed ? table.outcome : null
  const song = outcome ? songCard(round.card) : null

  const step = useSteps(revealed, STEPS)
  const [turned, judged, home] = [step >= 1, step >= 2, step >= 3]
  const winnerId = outcome?.winnerPlayerId ?? null

  // Whose cards lie on the table. The engine has already put the song among the winner's; it is drawn on its own.
  const rowOf = home && winnerId ? winnerId : ownerId
  const all = timelines[rowOf] ?? []
  const own = song && rowOf === winnerId ? all.findIndex((c) => c.id === song.id) : -1
  const cards = all.filter((_, i) => i !== own)
  const lying = timeline || (home && winnerId != null)
  const pick = table.answer ?? table.aim
  const slot = home && song && winnerId ? cards.filter((c) => c.year <= song.year).length : timeline ? pick.slot : null
  const card = cardSize(lying ? cards.length + 1 : 1, revealed ? CARD.reveal : CARD.largest)
  const at = placeRow({ count: lying ? cards.length : 0, song: slot ?? "waiting", width: WIDTH, card, gap: GAP })

  const section = useRef<HTMLElement>(null)
  useTableSounds({ session, phase, section, step, slot, outcome })

  const figure = useRef<HTMLDivElement>(null)
  useBounce(figure, levels, playing && phase === "guessing")

  const others = after(ownerId, game.turnOrder, players)
  const shownInTurn = timeline ? others : [...others, ...players.filter((p) => p.id === ownerId)]
  const picks = [...(table.answer ? [{ ...table.answer, playerId: ownerId }] : []), ...table.bets]

  // Name the year: the song lies in front of the dial, then in front of the years people said.
  const beside = (WIDTH - card - GAP - picksWidth(picks.filter((p) => p.year != null).length)) / 2
  const songX = lying ? at.song! : revealed || challenge ? beside : 0

  const said = describePick(mode, cards, pick)
  const title =
    phase === "finding"
      ? `${owner}, get ready`
      : challenge
        ? pick.slot == null && pick.year == null
          ? `${owner} ran out of time`
          : `${owner} says ${lower(said)}`
        : timeline
          ? `${owner}, where does it go?`
          : `${owner}, what year is it?`
  const hint =
    phase === "finding"
      ? trouble.songError
        ? "No song yet"
        : "Finding a song…"
      : timeline
        ? pick.slot == null
          ? "Not placed yet"
          : describeSlot(cards, pick.slot)
        : "The closest year gets the card"

  return (
    <main className="tv-table" data-step={revealed ? step : undefined}>
      {revealed ? null : (
        <p className="tv-where">
          <span className="hud-chip hud-white">Round {round.number}</span>
          <span className="hud-chip hud-dark">
            <span>First to {target} cards</span>
          </span>
        </p>
      )}

      {revealed ? null : (
        <div className="tv-hero" key={`hero ${ownerId}`}>
          <div ref={figure} className="tv-hero-figure">
            {/* Only the camera of this scene shows the floor where the player stands in the page. */}
            <Jam cast={phase === "guessing" || undefined} active name={owner} mood={phase === "finding" ? "idle" : "listening"} />
          </div>
        </div>
      )}

      {revealed && outcome && song ? (
        <Told song={song} outcome={outcome} owner={owner} winner={winnerId ? nameOf(players, winnerId) : null} timeline={timeline} />
      ) : challenge ? (
        <Challenge session={session} players={players} />
      ) : shownInTurn.length ? (
        <Rivals key={`rivals ${round.id}`} players={shownInTurn} timelines={timelines} tokens={tokens} target={target} />
      ) : null}

      <PlayedCards key={`played ${round.id}`} plays={plays} players={players} />

      {revealed ? (
        <>
          <p className="tv-row-name hud-chip hud-dark" key={`name ${rowOf}`}>
            <span>{nameOf(players, rowOf)}</span>
            <span>{home ? all.length : cards.length} of {target}</span>
          </p>
          <div className="tv-actions" data-line>
            <button type="button" className={PRIMARY} autoFocus onClick={onNext}>
              {/* Not before the card has told it. */}
              {winnerNext && judged ? "See the winner" : "Next round"}
            </button>
            {winnerNext ? null : (
              <button type="button" className={QUIET} onClick={onFinish}>
                End game
              </button>
            )}
          </div>
        </>
      ) : (
        <div className={`tv-call hud-panel ${challenge ? "hud-white" : "hud-dark"}`}>
          <div aria-live="polite">
            <Fit as="h1" key={title} className="tv-pop" max={3.1} min={1.5}>
              {title}
            </Fit>
          </div>
          {challenge ? null : <p data-pick={(pick.slot != null && phase === "guessing") || undefined}>{hint}</p>}
        </div>
      )}

      <section
        ref={section}
        className="tv-cards"
        aria-label={lying ? `${nameOf(players, rowOf)}'s cards` : "The year"}
        data-tight={at.strip != null || undefined}
        style={{ "--card-w": `${card}rem`, "--strip": `${at.strip ?? card}rem`, "--beside": `${beside + card + GAP}rem` } as CSSProperties}
      >
        {lying
          ? cards.map((c, i) => (
              <div key={`${rowOf} ${keyOf(cards, i)}`} className="tv-card tv-dealt" style={{ "--x": `${at.cards[i]}rem`, "--i": i, zIndex: i + 1 } as CSSProperties}>
                <SongCard {...c} />
              </div>
            ))
          : revealed || challenge
            ? <YearPicks picks={picks} ownerId={ownerId} players={players} outcome={turned ? outcome : null} />
            : <YearDial year={table.aim.year} />}

        <div
          className="tv-card tv-song"
          data-state={!lying ? "aside" : slot == null ? "waiting" : phase === "guessing" ? "held" : "put"}
          data-falls={(home && !winnerId) || undefined}
          data-moves={(home && winnerId && (winnerId !== ownerId || !timeline)) || undefined}
          style={{ "--x": `${songX}rem` } as CSSProperties}
        >
          {turned && song ? (
            <SongCard {...song} state={!judged ? "face" : home ? (winnerId ? "won" : "lost") : winnerId === ownerId ? "won" : "lost"} />
          ) : (
            <SongCard state="hidden" />
          )}
        </div>

        {timeline && !home && (challenge || revealed)
          ? at.gaps.map((x, i) => {
              const bet = table.bets.find((b) => b.slot === i)
              if (bet) {
                const name = nameOf(players, bet.playerId)
                const best = judged && winnerId === bet.playerId
                return (
                  <div key={`gap-${i}`} className="tv-bet" data-coin={bet.playerId} data-best={best || undefined} style={{ "--x": `${x}rem` } as CSSProperties}>
                    <Token owner={name} size="5rem" />
                    <Name>{name}</Name>
                  </div>
                )
              }
              return challenge && i !== slot ? <i key={`gap-${i}`} className="tv-gap" style={{ "--x": `${x}rem` } as CSSProperties} aria-hidden="true" /> : null
            })
          : null}
      </section>

      <SongAlert {...trouble} />
    </main>
  )
}

/** The others decide whether to pay a token. */
function Challenge({ session, players }: { session: TvSession; players: Player[] }) {
  const ownerId = session.game.currentRound!.activePlayerId
  const { bets, passed } = session.table
  const deciding = players.filter(
    (p) => p.id !== ownerId && (session.tokens[p.id] ?? 0) > 0 && !passed.includes(p.id) && !bets.some((b) => b.playerId === p.id)
  )
  return (
    <aside className="tv-challenge">
      <div className="hud-panel hud-drums">
        <h2>Is it wrong?</h2>
        <p>
          {session.mode === "timeline"
            ? "Pay a token to put the song somewhere else. If you are right, the card is yours."
            : "Pay a token to say a different year. The closest gets the card."}
        </p>
      </div>
      <div className="hud-panel hud-dark" data-many={deciding.length > 6 || undefined}>
        <h3>Still deciding</h3>
        <ul>
          {deciding.map((p) => (
            <li key={p.id}>
              <Jam name={p.displayName} mood="stealing" />
              <Name>{p.displayName}</Name>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}

/** Song, verdict and what the player earned on the side. */
function Told({ song, outcome, owner, winner, timeline }: { song: Song; outcome: Outcome; owner: string; winner: string | null; timeline: boolean }) {
  const { ownerRight, titleGuess, titleRight, yearGuess, yearRight, tokensWon } = outcome
  const verdict = !winner ? "Nobody gets this card" : ownerRight ? `${winner} gets the card` : `${winner} takes the card!`
  return (
    <>
      <div className="tv-told">
        <p className="tv-year hud-title hud-bass">{song.year}</p>
        <div>
          <div className="tv-title hud-panel hud-dark">
            <Fit as="h1" max={3.6} min={1.6}>
              {song.title}
            </Fit>
          </div>
          <p className="tv-artist hud-panel hud-white">
            <span>{song.artist}</span>
          </p>
        </div>
      </div>

      <div className="tv-verdict">
        <div className="tv-verdict-figure">
          <Jam name={winner ?? owner} mood={winner ? "happy" : "sad"} />
        </div>
        <div className={`hud-panel ${!winner ? "hud-dark" : ownerRight ? "hud-guitar" : "hud-drums"}`}>
          <Fit max={3.4} min={1.2}>
            {verdict}
          </Fit>
        </div>
      </div>

      <ul className="tv-extras" aria-label={`Extra answers from ${owner}`}>
        {titleGuess ? (
          <li className={`hud-chip ${titleRight ? "hud-guitar" : "hud-dark"}`}>
            {titleRight ? "Title right" : <><span>“{titleGuess}”</span> is not the title</>}
          </li>
        ) : null}
        {yearGuess != null && (timeline || yearRight) ? (
          <li className={`hud-chip ${yearRight ? "hud-guitar" : "hud-dark"}`}>
            {yearRight ? "Exact year" : `${yearGuess} is not the year`}
          </li>
        ) : null}
        {tokensWon ? (
          <li className="hud-chip hud-white">
            <span>{owner}</span> wins <Token count={tokensWon} size="2.4rem" />
          </li>
        ) : null}
      </ul>
    </>
  )
}

/** Sounds and hits of the card modes. It only watches, like useMoments. */
function useTableSounds({
  session,
  phase,
  section,
  step,
  slot,
  outcome
}: {
  session: TvSession
  phase: TvPhase
  section: React.RefObject<HTMLElement | null>
  step: number
  slot: number | null
  outcome: Outcome | null
}) {
  const { bets } = session.table

  usePhaseChange(slot, (_, now) => {
    if (now != null && phase === "guessing") sfx("place")
  })

  usePhaseChange(bets.length, (before, now) => {
    if (now <= before) return
    sfx("coin")
    // The stage shakes and sparks where the coin lands. Its own coin lies behind ours.
    const coin = section.current?.querySelector(`[data-coin="${bets.at(-1)!.playerId}"] .token-coin`)
    if (!coin) return
    const box = coin.getBoundingClientRect()
    stageHit("coin", { x: (box.left + box.width / 2) / window.innerWidth, y: (box.top + box.height / 2) / window.innerHeight, size: (box.height * 0.6) / window.innerHeight })
  })
  useEffect(() => {
    if (phase === "reveal" || phase === "finding") stageHit("coins-clear")
  }, [phase])
  useEffect(() => () => stageHit("coins-clear"), [])

  usePhaseChange(step, (_, now) => {
    if (now === 1) sfx("flip")
    else if (now === 2) {
      sfx(outcome?.winnerPlayerId ? "correct" : "wrong")
      if (outcome?.winnerPlayerId) stageHit("points", { x: 0.4, y: 0.35 })
    } else if (now === 3 && outcome?.winnerPlayerId) sfx("place")
  })
}

/** Used by the roster to tell who has done what. */
export function callOf(session: TvSession, round: Round, id: string): "up" | "bet" | "pass" | "deciding" | undefined {
  if (id === round.activePlayerId) return "up"
  if (round.phase !== "steal_open") return undefined
  if (session.table.bets.some((b) => b.playerId === id)) return "bet"
  if (session.table.passed.includes(id) || !(session.tokens[id] ?? 0)) return "pass"
  return "deciding"
}
