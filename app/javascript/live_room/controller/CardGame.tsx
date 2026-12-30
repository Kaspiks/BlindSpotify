import { m, useDragControls } from "motion/react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Standings } from "../features/live-room/components/Standings"
import { buzz } from "../fx"
import type { PublicPlayer, PublicRound, PublicTable } from "../tv/protocol"
import { CARD_PRICE, MAX_TOKENS, SWAP_PRICE, describePick, describeSlot, pickIsFree, type Pick } from "../tv/table"
import { Icon } from "../ui/Icon"
import { SongCard } from "../ui/SongCard"
import { Token } from "../ui/Token"
import { ActionCards } from "./ActionCards"
import { CardRow, type RowCard, type RowHandle } from "./CardRow"
import { Dock, EveryoneElse, LastPlay, Say, type Send } from "./parts"
import { clearOfEdge, useThrottled } from "./gestures"
import { StateTitle } from "./StateTitle"
import type { ReceivedState } from "./useController"
import { useTapOnce } from "./useTapOnce"
import { YearDial } from "./YearDial"

/** The TV shows where the card is being held. Six times a second looks smooth there and is easy on the network. */
const AIM_MS = 170

type Props = { state: ReceivedState; round: PublicRound; table: PublicTable; me: PublicPlayer; captain: string; isCaptain: boolean; send: Send }

export function viewInCardGame(round: PublicRound, me: PublicPlayer) {
  const mine = round.activePlayerId === me.id
  if (round.phase === "resolved") return round.table?.outcome?.winnerPlayerId === me.id ? "won" : "result"
  if (round.phase !== "steal_open") return mine ? "my_turn" : "their_turn"
  if (mine) return "locked"
  return round.table?.waitingFor.includes(me.id) ? "challenge" : "watching"
}

/** Timeline and Name the year: a turn, the challenge after it, and the card turning over. */
export function CardGame(props: Props) {
  const { state, round, me, send } = props
  const nameOf = (id: string | null | undefined) => state.players.find((p) => p.id === id)?.name ?? "Player"
  const owner = state.players.find((p) => p.id === round.activePlayerId)
  const shared = { ...props, owner, nameOf }

  if (round.phase === "resolved") return <TurnedOver {...shared} />
  if (round.phase === "steal_open") return owner?.id === me.id || !props.table.waitingFor.includes(me.id) ? <Waiting {...shared} /> : <Challenge {...shared} />

  const playing = round.phase === "main_guess_open"
  const tricks = <ActionCards round={round} me={me} send={send} title="Tricks" />
  if (owner?.id !== me.id) {
    return (
      <>
        <Say who={owner} mood="guessing">
          <StateTitle>
            {owner?.name ?? "Player"} is {state.mode === "year" ? "naming the year" : "placing it"}
          </StateTitle>
          <p className="body text-fg-soft">
            {!playing ? "The song is about to start." : me.tokens ? "Think it's wrong? You can pay a token soon." : "You have no tokens, so you can't challenge this one."}
          </p>
        </Say>
        <LastPlay round={round} me={me} nameOf={nameOf} />
        <Collection title={`${owner?.name ?? "Player"}'s cards`} cards={owner?.timeline ?? []} />
        {tricks}
        <Collection title="Your cards" cards={me.timeline} />
      </>
    )
  }
  return (
    <>
      <Say who={me} mood="guessing">
        <StateTitle>{!playing ? "You're up" : state.mode === "year" ? "Which year?" : "Place it"}</StateTitle>
        <p className="body">{!playing ? "The song is about to start." : state.mode === "year" ? "When did this song come out?" : "Drag the card to its place in time."}</p>
      </Say>
      {/* Gone while a new song is looked for, so every song starts with an empty form. */}
      {playing ? <MyTurn {...shared}>{tricks}</MyTurn> : tricks}
    </>
  )
}

type Shared = Props & { owner: PublicPlayer | undefined; nameOf: (id: string | null | undefined) => string }

function MyTurn({ state, round, me, send, nameOf, children }: Shared & { children: ReactNode }) {
  const byYear = state.mode === "year"
  const cards = me.timeline
  const [slot, setSlot] = useState(() => Math.ceil(cards.length / 2))
  const [year, setYear] = useState<number | null>(null)
  const [title, setTitle] = useState("")
  const [bonusYear, setBonusYear] = useState("")
  const [sent, once] = useTapOnce()
  const aim = useThrottled((pick: { slot?: number; year?: number }) => send({ kind: "aim", ...pick }), AIM_MS)

  // A card bought during the turn moves the places after it.
  const had = useRef(cards)
  useEffect(() => {
    const before = had.current
    had.current = cards
    if (cards.length !== before.length + 1) return
    const at = cards.findIndex((c, i) => c.title !== before[i]?.title || c.year !== before[i]?.year)
    if (at < slot) setSlot(slot + 1)
  }, [cards, slot])

  useEffect(() => {
    if (byYear) {
      if (year != null) aim({ year })
    } else aim({ slot })
  }, [aim, byYear, slot, year, cards.length])

  const ready = byYear ? year != null : true
  const lock = () =>
    once(() => {
      buzz("card")
      send({ kind: "lock_in", ...(byYear ? { year: year! } : { slot, year: bonusYear ? Number(bonusYear) : undefined }), text: title.trim() || undefined })
    })

  return (
    <>
      <section className="table-panel">
        {byYear ? (
          <YearDial year={year} onYear={setYear} label="Year of the song" />
        ) : (
          <>
            <CardRow cards={cards} label="Your cards, oldest first" slot={slot} onSlot={setSlot} />
            <p className="row-words" aria-live="polite">
              {describeSlot(cards, slot)}
            </p>
          </>
        )}
        <form
          className="bonus"
          onSubmit={(e) => {
            e.preventDefault()
            ;(document.activeElement as HTMLElement | null)?.blur()
          }}
        >
          <label className="field">
            <span className="field-label">
              Title <Gain />
            </span>
            <input className="field-input" value={title} maxLength={200} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" placeholder="If you know it" onChange={(e) => setTitle(e.target.value)} />
          </label>
          {byYear ? null : (
            <label className="field">
              <span className="field-label">
                Year <Gain />
              </span>
              <input className="field-input tabular-nums" value={bonusYear} inputMode="numeric" autoComplete="off" enterKeyHint="done" placeholder="Exact" onChange={(e) => setBonusYear(e.target.value.replace(/\D/g, "").slice(0, 4))} />
            </label>
          )}
        </form>
        {byYear ? <p className="small text-fg-soft">The exact year earns a token too.</p> : null}
      </section>
      <LastPlay round={round} me={me} nameOf={nameOf} />
      <Shop me={me} send={send} />
      {children}
      <Dock>
        <button type="button" className="btn btn-primary btn-lg btn-block" disabled={sent || !ready} aria-busy={sent} onClick={lock}>
          {sent ? "Sending" : ready ? "Lock in" : "Pick a year"}
        </button>
      </Dock>
    </>
  )
}

const Gain = () => (
  <span className="gain">
    +<Token size={18} />
  </span>
)

/** What tokens buy during your own turn. */
function Shop({ me, send }: { me: PublicPlayer; send: Send }) {
  const [sent, once] = useTapOnce()
  const offers = [
    { kind: "swap_song", name: "Swap the song", price: SWAP_PRICE },
    { kind: "buy_card", name: "Buy a card", price: CARD_PRICE }
  ] as const
  return (
    <section className="shop" aria-label="Buy with tokens">
      {offers.map(({ kind, name, price }) => {
        const short = price - me.tokens
        return (
          <button
            key={kind}
            type="button"
            className="shop-offer"
            disabled={short > 0 || sent}
            onClick={() =>
              once(() => {
                buzz("card")
                send({ kind })
              })
            }
          >
            <Token count={price} size={30} />
            <span>
              <b>{name}</b>
              {short > 0 ? <small>{me.tokens ? `${short} more needed` : "No tokens"}</small> : null}
            </span>
          </button>
        )
      })}
    </section>
  )
}

function Collection({ title, cards, fresh }: { title: string; cards: RowCard[]; fresh?: string }) {
  return (
    <section className="table-panel">
      <h2 className="title-sm row-title">
        {title} <span className="text-fg-soft">{cards.length}</span>
      </h2>
      <CardRow cards={cards} label={title} fresh={fresh} />
    </section>
  )
}

/** The rival has chosen. Is it wrong? Put a token on the right place, or on the right year. */
function Challenge({ state, table, me, send, owner, nameOf }: Shared) {
  const { mode } = state
  const cards = owner?.timeline ?? []
  const name = owner?.name ?? "Player"
  const answer = table.answer
  const said = !!answer && (answer.slot != null || answer.year != null)
  const taken: Pick[] = [...(answer ? [answer] : []), ...table.bets]
  const [slot, setSlot] = useState<number | null>(null)
  const [year, setYear] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [sent, once] = useTapOnce()
  const row = useRef<RowHandle>(null)

  const pick: Pick = { slot: mode === "year" ? null : slot, year: mode === "year" ? year : null }
  const picked = pick.slot != null || pick.year != null
  const free = picked && pickIsFree(mode, cards, pick, taken)
  const isFree = (g: number) => pickIsFree(mode, cards, { slot: g, year: null }, taken)
  const holder = picked && !free ? (table.bets.find((b) => (mode === "year" ? b.year === year : b.slot === slot))?.playerId ?? owner?.id) : null
  const put = (g: number | null) => {
    if (g != null && g !== slot) buzz("tap")
    setSlot(g)
  }

  return (
    <>
      <Say who={owner} mood="listening">
        <StateTitle>{said ? `Is ${name} right?` : `${name} ran out of time`}</StateTitle>
        <p className="body">
          {!said
            ? "Know it? Pay a token and take the card."
            : mode === "year"
              ? `${name} says ${answer!.year}. The closest year gets the card.`
              : `${name} says ${lower(describePick(mode, cards, answer!))}.`}
        </p>
      </Say>
      <section className="table-panel">
        {mode === "year" ? (
          <>
            <YearDial year={year} onYear={setYear} label="Your year" />
            <Said table={table} owner={owner} nameOf={nameOf} />
          </>
        ) : (
          <>
            <CardRow
              ref={row}
              cards={cards}
              label={`${name}'s cards, oldest first`}
              slot={answer?.slot ?? null}
              tag={name}
              onGap={(g) => put(g === slot ? null : g)}
              isFree={isFree}
              chosen={over ?? slot}
              marks={table.bets.flatMap((b) => (b.slot == null ? [] : [{ slot: b.slot, name: nameOf(b.playerId) }]))}
            />
            <LooseToken placed={slot != null} gapAt={(px, py) => row.current?.gapAt(px, py) ?? null} onOver={setOver} onPut={put} words={slot == null ? "Drag your token to the right place, or tap it" : describeSlot(cards, slot)} />
          </>
        )}
      </section>
      <Dock className="dock-pair">
        <button
          type="button"
          className="btn btn-primary btn-lg btn-block"
          disabled={!free || sent}
          aria-busy={sent}
          onClick={() =>
            once(() => {
              buzz("card")
              send({ kind: "challenge", ...(mode === "year" ? { year: year! } : { slot: slot! }) })
            })
          }
        >
          {sent ? "Sending" : holder ? `Taken by ${nameOf(holder)}` : picked ? "Challenge, 1 token" : mode === "year" ? "Pick a year" : "Pick a place"}
        </button>
        <button type="button" className="btn btn-quiet btn-block" disabled={sent} onClick={() => once(() => send({ kind: "pass" }))}>
          Let it go
        </button>
      </Dock>
    </>
  )
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** The player's own token. It is carried to a gap in the row above. */
function LooseToken({ placed, words, gapAt, onOver, onPut }: { placed: boolean; words: string; gapAt: (x: number, y: number) => number | null; onOver: (gap: number | null) => void; onPut: (gap: number | null) => void }) {
  const controls = useDragControls()
  const over = useRef<number | null>(null)
  const carried = useRef(false)
  return (
    <div className="loose">
      <m.span
        className="loose-token"
        data-placed={placed || undefined}
        drag
        dragListener={false}
        dragControls={controls}
        dragSnapToOrigin
        dragMomentum={false}
        whileDrag={{ scale: 1.2, zIndex: 9 }}
        onPointerDown={(e) => clearOfEdge(e) && controls.start(e)}
        onDragStart={() => (carried.current = true)}
        onDrag={(e) => {
          const { clientX, clientY } = e as globalThis.PointerEvent
          const gap = gapAt(clientX, clientY)
          if (gap === over.current) return
          over.current = gap
          if (gap != null) buzz("tap")
          onOver(gap)
        }}
        onDragEnd={() => {
          if (carried.current && over.current != null) onPut(over.current)
          carried.current = false
          over.current = null
          onOver(null)
        }}
      >
        <Token size={56} />
      </m.span>
      <p className="row-words" aria-live="polite">
        {words}
      </p>
    </div>
  )
}

/** Name the year: everybody's year so far. */
function Said({ table, owner, nameOf }: { table: PublicTable; owner: PublicPlayer | undefined; nameOf: Shared["nameOf"] }) {
  const said = [...(table.answer?.year != null && owner ? [{ playerId: owner.id, year: table.answer.year }] : []), ...table.bets]
  return (
    <ul className="said">
      {said.map((b) => (
        <li key={b.playerId}>
          <Token owner={nameOf(b.playerId)} size={34} />
          <span>{nameOf(b.playerId)}</span>
          <b>{b.year}</b>
        </li>
      ))}
    </ul>
  )
}

/** My part is done: I am the one being challenged, or I have challenged, passed or have no token. */
function Waiting({ state, table, me, owner, nameOf }: Shared) {
  const { mode } = state
  const mine = owner?.id === me.id
  const cards = owner?.timeline ?? []
  const bet = table.bets.find((b) => b.playerId === me.id)
  const passed = table.passed.includes(me.id)
  const waiting = table.waitingFor.map(nameOf)
  const answer = table.answer
  const said = !!answer && (answer.slot != null || answer.year != null)
  return (
    <>
      <Say who={me} mood={bet ? "stealing" : "listening"}>
        <StateTitle>{mine ? (said ? "Locked in" : "Out of time") : bet ? "Token down" : passed ? "You let it go" : "No tokens"}</StateTitle>
        <p className="body">
          {mine
            ? said
              ? `You said ${lower(describePick(mode, cards, answer!))}.`
              : "The others can still take the card."
            : bet
              ? `You said ${lower(describePick(mode, cards, bet))}.`
              : passed
                ? "Watch the TV, the card turns over soon."
                : "A challenge costs one. Name a title on your turn to win one."}
        </p>
        {waiting.length ? (
          <p className="small text-fg-soft" aria-live="polite">
            Waiting for {waiting.join(", ")}
          </p>
        ) : null}
      </Say>
      <section className="table-panel">
        {mode === "year" ? (
          <Said table={table} owner={owner} nameOf={nameOf} />
        ) : (
          <CardRow
            cards={cards}
            label={`${mine ? "Your" : `${owner?.name}'s`} cards, oldest first`}
            slot={answer?.slot ?? null}
            tag={mine ? "You" : owner?.name}
            marks={table.bets.flatMap((b) => (b.slot == null ? [] : [{ slot: b.slot, name: nameOf(b.playerId) }]))}
          />
        )}
      </section>
      {mode === "year" || !mine ? <Collection title="Your cards" cards={me.timeline} /> : null}
    </>
  )
}

function TurnedOver({ state, round, table, me, captain, isCaptain, send, owner, nameOf }: Shared) {
  const { mode } = state
  const { outcome, bets } = table
  const song = round.song
  const mine = owner?.id === me.id
  const winner = state.players.find((p) => p.id === outcome?.winnerPlayerId)
  const won = winner?.id === me.id
  const bet = bets.find((b) => b.playerId === me.id)
  const lost = (mine || !!bet) && !won
  const title = won
    ? mine
      ? "It's yours!"
      : "You took it!"
    : winner
      ? `${winner.name} ${winner.id === owner?.id ? "gets" : "takes"} the card`
      : "Nobody gets it"
  /** The row as it was when the player chose. */
  const before = (owner?.timeline ?? []).filter((c) => !(winner?.id === owner?.id && c.title === song?.title && c.year === outcome?.year))
  const ownerName = mine ? "You" : (owner?.name ?? "Player")
  const said = table.answer && (table.answer.slot != null || table.answer.year != null) ? `${ownerName} said ${lower(describePick(mode, before, table.answer))}` : `${ownerName} ran out of time`

  return (
    <>
      <div className="phone-say" role="status">
        <div className="phone-say-words">
          <StateTitle className={won ? "title-lg fx-accept" : "title-lg"}>{title}</StateTitle>
          {bet && !won ? <p className="body">Your token is gone.</p> : null}
        </div>
      </div>
      {song && outcome ? (
        <div className="answer answer-card">
          <SongCard size="m" title={song.title} artist={song.artist} year={outcome.year} artworkUrl={song.artworkUrl} state={won ? "won" : lost ? "lost" : "face"} />
          <ul className="checks">
            <Check ok={outcome.ownerRight}>{said}</Check>
            {bets.map((b) => (
              <Check key={b.playerId} ok={b.playerId === outcome.winnerPlayerId}>
                {b.playerId === me.id ? "You" : nameOf(b.playerId)} said {lower(describePick(mode, before, b))}
              </Check>
            ))}
            {outcome.titleGuess ? <Check ok={outcome.titleRight}>Title: {outcome.titleGuess}</Check> : null}
            {mode === "timeline" && outcome.yearGuess != null ? <Check ok={outcome.yearRight}>Year: {outcome.yearGuess}</Check> : null}
            {outcome.tokensWon ? (
              <li className="checks-tokens">
                <Token count={outcome.tokensWon} size={34} />
                <span>{outcome.tokensWon === 1 ? "token" : "tokens"} for {mine ? "you" : ownerName}</span>
              </li>
            ) : (outcome.titleRight || outcome.yearRight) && owner?.tokens === MAX_TOKENS ? (
              <li>{MAX_TOKENS} tokens is the most you can hold</li>
            ) : null}
          </ul>
        </div>
      ) : null}
      <Collection key={me.timeline.length} title="Your cards" cards={me.timeline} fresh={won ? song?.title : undefined} />
      {isCaptain ? (
        <>
          <EveryoneElse players={state.players} selfId={me.id} send={send} />
          <Dock>
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => send({ kind: "next_round" })}>
              {state.hasWinner ? "Finish the game" : "Next round"}
            </button>
            {state.hasWinner ? null : (
              <button type="button" className="btn btn-quiet btn-block" onClick={() => send({ kind: "finish_game" })}>
                End game
              </button>
            )}
          </Dock>
        </>
      ) : (
        <>
          <Standings unit="cards" selfId={me.id} players={state.players.map((p) => ({ ...p, away: !p.online, rank: p.score * 100 + p.tokens, note: <Token count={p.tokens} size={16} /> }))} />
          <p className="body phone-foot">{state.hasWinner ? `${captain} ends the game.` : `${captain} starts the next round.`}</p>
        </>
      )}
    </>
  )
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li data-ok={ok || undefined}>
      <Icon name={ok ? "check" : "x"} />
      <span>{children}</span>
      <span className="sr-only">{ok ? ", right" : ", wrong"}</span>
    </li>
  )
}
