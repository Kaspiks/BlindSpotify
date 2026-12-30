import { m, useDragControls } from "motion/react"
import { useEffect, useRef, useState, type CSSProperties } from "react"
import { CARDS, TRICKS, adjustment, choiceName, describePlay, stemChoices, whyNot, type CardId, type HandCard, type Stem, type StemChoice } from "../tv/cards"
import type { PublicPlayer, PublicRound, TvIntent } from "../tv/protocol"
import { buzz } from "../fx"
import { SLATS } from "../ui/coverSlats"
import { Icon } from "../ui/Icon"
import { CardBack, CardFront, cardTone } from "./CardArt"
import { Sheet, clearOfEdge } from "./gestures"
import { tilt } from "./tilt"
import { useTapOnce } from "./useTapOnce"

const TAB_TONE: Record<keyof typeof TRICKS, Stem> = { Stems: "drums", Solos: "vocals", Boosts: "bass", Effects: "melody" }

/** How far up a card has to go to be played, in pixels. */
const LINE = 92

/** A player's hand, held as a fan. Flick a card up to play it, or tap it and use the button. */
export function ActionCards({ round, me, send, title = "Your cards", free }: {
  round: PublicRound
  me: PublicPlayer
  send: (i: TvIntent) => void
  title?: string
  /** No TV that has to answer and no limit, as in the tester demo. */
  free?: boolean
}) {
  const [picked, setPicked] = useState<CardId | null>(null)
  const [category, setCategory] = useState<keyof typeof TRICKS>("Stems")
  const [selection, setSelection] = useState<StemChoice | null>(null)
  const [amount, setAmount] = useState<number>()
  /** A card in the air: `past` the line it is played when let go. */
  const [held, setHeld] = useState<{ id: CardId; past: boolean } | null>(null)
  const [sent, once] = useTapOnce()
  /** The card on its way to the TV. Only for show: the TV decides whether it counts. */
  const [slam, setSlam] = useState<{ id: CardId; stem?: Stem } | null>(null)
  useEffect(() => {
    if (!slam) return
    const timer = window.setTimeout(() => setSlam(null), 1150)
    return () => window.clearTimeout(timer)
  }, [slam])

  const guessing = round.phase === "main_guess_open"
  const myPlay = round.plays.find((p) => p.playerId === me.id)
  const table = { mix: round.mix, stems: round.stems, parts: round.parts }
  const myTurn = round.activePlayerId === me.id
  const grouped = round.mixer && !myTurn
  const group: CardId[] = TRICKS[category]
  const cards = grouped ? me.cards.filter((card) => group.includes(card.id)) : me.cards
  /** Why this card cannot be played now, or null. */
  const problem = (card: HandCard): string | null =>
    myPlay ? "One card a round" : card.used ? "New card on your next turn" : !guessing ? "Wait for the song" : whyNot(card.id, table, myTurn)
  const playable = cards.filter((c) => !problem(c))
  const looked = cards.find((c) => c.id === picked)
  const active = playable.find((c) => c.id === picked)

  const open = active ? stemChoices(active.id, table) : []
  const choices = SLATS.flatMap((s) => open.filter((item) => item.stem === s))
  const needsStem = active && CARDS[active.id].picksStem
  const part = choices.find((c) => c.stem === selection?.stem && c.part === selection.part)
  const range = round.mixer && active && adjustment(active.id)
  useEffect(() => {
    if (!guessing) setPicked(null)
  }, [guessing])

  const play = (id: CardId, choice?: StemChoice, value?: number) => {
    const now = () => {
      buzz("card")
      setSlam({ id, stem: choice?.stem })
      setPicked(null)
      send({ kind: "play_card", round: round.number, card: id, ...choice, amount: value })
    }
    if (free) now()
    else once(now)
  }
  const pick = (id: CardId | null) => {
    buzz("tap")
    setPicked(id)
    setSelection(null)
    setAmount(undefined)
  }

  return (
    <section className="hand" data-grid={round.mixer || undefined} data-armed={active ? "" : undefined} data-held={held ? (held.past ? "past" : "up") : undefined}>
      <div className="hand-head">
        <h2 className="title-sm">{round.mixer ? (myTurn ? "Bring it back" : "Tricks") : title}</h2>
        <p className="small" role="status">
          {looked
            ? `${CARDS[looked.id].text}${problem(looked) ? ` ${problem(looked)}.` : ""}`
            : myPlay
              ? `You played ${describePlay(myPlay.card, myPlay.stem, myPlay.part, myPlay.amount)}`
              : !guessing
                ? "Wait for the song"
                : round.mixer
                  ? myTurn && !playable.length ? "No changes to undo yet" : free ? "Play as many as you like" : "Choose one card this round"
                : playable.length
                  ? "Flick one up to play it, or tap it"
                  : "None fit right now"}
        </p>
      </div>

      {grouped && (
        <div className="trick-groups" role="group" aria-label="Trick category">
          {(Object.keys(TRICKS) as (keyof typeof TRICKS)[]).map((name) => (
            <button type="button" key={name} data-stem={TAB_TONE[name]} aria-pressed={category === name}
              onClick={() => { pick(null); setCategory(name) }}>{name}</button>
          ))}
        </div>
      )}
      <div className="hand-table">
        <p className="hand-line" aria-hidden="true">
          {held?.past ? "Let go to play" : "Up here to play"}
        </p>
        <ul className="hand-cards" style={{ "--count": cards.length } as CSSProperties}>
          {cards.map((card, i) => {
            const reason = problem(card)
            return (
              <HeldCard
                key={card.id}
                card={card}
                index={i}
                reason={reason}
                usable={!reason}
                open={round.mixer}
                picked={picked === card.id}
                past={held?.id === card.id && held.past}
                flying={slam?.id === card.id}
                justPlayed={card.id === myPlay?.card}
                stem={active?.id === card.id ? part?.stem : undefined}
                onTap={() => pick(picked === card.id ? null : card.id)}
                onHold={(past) => setHeld(past == null ? null : { id: card.id, past })}
                onFlick={() => (CARDS[card.id].picksStem || (round.mixer && adjustment(card.id)) ? pick(card.id) : play(card.id))}
              />
            )
          })}
        </ul>
      </div>

      {active ? (
        <Sheet className="dock-play" onClose={() => pick(null)} closeLabel="Put the card back">
          {needsStem ? (
            <div className="stem-choice">
              <strong>{active.id === "add_stem" ? "Bring back one stem" : "Mute one stem"}</strong>
              <div role="group" aria-label="Choose one stem" className="stem-picker" data-picked={part ? "" : undefined}>
                {SLATS.map((stem) => choices.filter((c) => c.stem === stem)).filter((group) => group.length).map((group) => (
                  <div key={group[0]!.stem} className="stem-part" data-stem={group[0]!.stem} style={{ "--n": group.length } as CSSProperties}>
                    {group.map((choice) => (
                      <button key={choice.part ?? ""} type="button" data-press="" aria-pressed={choice === part} onClick={() => setSelection(choice)}>
                        {choice === part && <Icon name="check" className="h-4 w-4" />}
                        {choiceName(choice)}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {range && (
            <label className="trick-amount" data-stem={cardTone(active.id)}
              style={{ "--fill": `${(((amount ?? range.initial) - range.min) / (range.max - range.min)) * 100}%` } as CSSProperties}>
              {range.label}
              <output>{amount ?? range.initial}%</output>
              <input type="range" min={range.min} max={range.max} step={5} value={amount ?? range.initial}
                aria-label={range.label} aria-valuetext={`${amount ?? range.initial} percent`}
                onChange={(e) => setAmount(e.target.valueAsNumber)} />
            </label>
          )}
          <button
            type="button"
            disabled={sent || (needsStem && !part)}
            aria-busy={sent}
            onClick={() => play(active.id, part, range ? amount ?? range.initial : undefined)}
            className="btn btn-primary btn-lg btn-block"
          >
            {!needsStem ? (
              <>
                Play this card<span className="sr-only">: {CARDS[active.id].name}</span>
              </>
            ) : !part ? (
              "Pick a part"
            ) : (
              `${active.id === "add_stem" ? "Bring back" : "Take out"} ${choiceName(part).toLowerCase()}`
            )}
          </button>
        </Sheet>
      ) : null}

      {slam ? (
        <div className="card-slam" aria-hidden="true">
          <span className="card-slam-ring" />
          <span className="card-slam-card">
            <CardFront card={slam.id} stem={slam.stem} name={CARDS[slam.id].name} />
          </span>
        </div>
      ) : null}
    </section>
  )
}

type HeldCardProps = {
  card: HandCard
  index: number
  reason: string | null
  usable: boolean
  /** Lies open on the table, where a colourful card already says it can be played. */
  open: boolean
  picked: boolean
  past: boolean
  flying: boolean
  justPlayed: boolean
  stem?: Stem
  onTap: () => void
  /** In the air: is it past the line? Null when it is back in the hand. */
  onHold: (past: boolean | null) => void
  onFlick: () => void
}

function HeldCard({ card, index, reason, usable, open, picked, past, flying, justPlayed, stem, onTap, onHold, onFlick }: HeldCardProps) {
  const controls = useDragControls()
  const dragged = useRef(false)
  const wasPast = useRef(false)
  const { name, text, kind } = CARDS[card.id]
  const armed = picked && usable
  return (
    <m.li
      className="card-slot"
      style={{ "--i": index } as CSSProperties}
      data-picked={picked || undefined}
      data-past={past || undefined}
      drag={usable}
      dragListener={false}
      dragControls={controls}
      dragSnapToOrigin
      dragMomentum={false}
      whileDrag={{ scale: 1.08, zIndex: 9 }}
      onPointerDown={(e) => {
        dragged.current = false
        if (usable && clearOfEdge(e)) controls.start(e)
      }}
      onDragStart={() => {
        dragged.current = true
        wasPast.current = false
        onHold(false)
      }}
      onDrag={(_, { offset }) => {
        const now = offset.y < -LINE
        if (now === wasPast.current) return
        wasPast.current = now
        if (now) buzz("tap")
        onHold(now)
      }}
      onDragEnd={(_, { offset, velocity }) => {
        onHold(null)
        if (offset.y < -LINE || (velocity.y < -650 && offset.y < -36)) onFlick()
      }}
    >
      <button
        type="button"
        aria-pressed={picked}
        aria-disabled={!usable || undefined}
        data-card={card.id}
        data-stem={cardTone(card.id)}
        data-kind={kind}
        data-flying={flying || undefined}
        data-just-played={justPlayed || undefined}
        {...(usable ? tilt : {})}
        onClick={(e) => {
          // `detail` is 0 for the keyboard, which never comes at the end of a drag.
          if (!dragged.current || e.detail === 0) onTap()
        }}
        className={`play-card ${armed ? "is-armed" : card.used ? "is-used" : usable ? "is-ready" : "is-off"}`}
      >
        <span className="card-body">
          <span className="card-side" aria-hidden={card.used || undefined}>
            <CardFront card={card.id} stem={stem} name={name} text={text} state={past ? "Let go to play" : armed ? "Armed" : usable && !open ? "Ready" : null} />
          </span>
          <CardBack>
            {card.used ? (
              <span className="card-back-say">
                <span className="play-card-state">Used</span>
                <span className="sr-only">{name}.</span>
              </span>
            ) : null}
          </CardBack>
        </span>
        {reason && !card.used ? <span className="sr-only">{reason}</span> : null}
      </button>
    </m.li>
  )
}
