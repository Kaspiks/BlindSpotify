import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { ActionCards } from "../controller/ActionCards"
import { GuessForm } from "../controller/GuessForm"
import { Scene } from "../controller/Scene"
import { StateTitle } from "../controller/StateTitle"
import { Springs } from "../controller/gestures"
import { Dock } from "../controller/parts"
import { SlatWipe, buzz, usePressFeedback } from "../fx"
import { checkGuess, isTitle } from "../lib/game/matching"
import { DRUM_BREAK_MS, STEMS, TRICKS, choiceName, isOriginal, originalMix, partLevel, playOnMix, type CardId, type Mix, type Stem, type StemChoice, type Table } from "../tv/cards"
import type { PublicPlayer, PublicRound, TvIntent } from "../tv/protocol"
import { TvAudio } from "../tv/tvAudio"
import { BrandMark, Cover, Icon, SLATS, SlatLoader, SongCard } from "../ui"

export type DemoPart = { name: Stem; part: string | null; url: string }
type Props = { parts: DemoPart[]; seconds: number; note: string; revealUrl: string; csrfToken: string; backUrl: string; moreUrl?: string }
type Answer = { title: string; artist: string; year: number | null; cover: string | null }
type Guess = { text: string; year?: string }

const PLAYER: PublicPlayer = {
  id: "me", name: "You", score: 0, online: true, tokens: 0, timeline: [],
  cards: Object.values(TRICKS).flat().map((id: CardId) => ({ id, used: false }))
}

/** One song for testers: the parts, the action cards and "Name it" of the real game, on one phone and without a room. */
export function DemoPage({ parts, seconds, note, revealUrl, csrfToken, backUrl, moreUrl }: Props) {
  const audio = useRef<TvAudio | null>(null)
  /** Where the song was paused. */
  const pausedAt = useRef(0)
  const [stage, setStage] = useState<"ready" | "loading" | "playing" | "paused" | "failed">("ready")
  const [mix, setMix] = useState<Mix>(originalMix)
  const [guessing, setGuessing] = useState(false)
  const [guess, setGuess] = useState<Guess | null>(null)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [problem, setProblem] = useState("")
  usePressFeedback()

  const table: Table = useMemo(() => {
    const byStem: Partial<Record<Stem, string[]>> = {}
    for (const { name, part } of parts) if (part) (byStem[name] ??= []).push(part)
    return { mix, stems: STEMS.filter((stem) => parts.some((p) => p.name === stem)), parts: byStem }
  }, [parts, mix])

  useEffect(() => () => audio.current?.dispose(), [])
  useEffect(() => audio.current?.applyMix(mix), [mix])
  // The drums come back by themselves.
  useEffect(() => {
    if (mix.drumsBackAt == null) return
    const timer = window.setTimeout(() => setMix((now) => ({ ...now, drumsBackAt: null })), Math.max(0, mix.drumsBackAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [mix.drumsBackAt])

  const play = async () => {
    setStage("loading")
    try {
      audio.current ??= new TvAudio(() => {})
      await audio.current.load({ url: "", seconds, layers: parts.map(({ name, part, url }) => ({ name, url, part: part ?? undefined })) })
      await audio.current.play(undefined, pausedAt.current)
      audio.current.applyMix(mix)
      setStage("playing")
    } catch (error) {
      // No longer a tester, or the demo was closed: the server has a page that says so.
      if (/HTTP 40[134]/.test(String(error))) return window.location.reload()
      setStage("failed")
    }
  }
  const pause = () => {
    pausedAt.current = audio.current?.position ?? 0
    audio.current?.stop()
    setStage("paused")
  }

  const toggle = (choice: StemChoice) => {
    buzz("tap")
    setMix((now) => playOnMix(partLevel(choice.stem, choice.part, now) > 0 ? "remove_stem" : "add_stem", { ...table, mix: now }, choice, Date.now()))
  }
  const send = (intent: TvIntent) => {
    if (intent.kind !== "play_card") return
    const { card, stem, part, amount } = intent
    setMix((now) => playOnMix(card, { ...table, mix: now }, stem ? { stem, part } : undefined, Date.now(), amount))
  }

  const reveal = async (made: Guess | null) => {
    setProblem("")
    try {
      const res = await fetch(revealUrl, { method: "POST", credentials: "same-origin", headers: { "X-CSRF-Token": csrfToken, Accept: "application/json" } })
      if (res.status === 409) return setProblem("The song has been changed. Load the page again to hear the new one.")
      if (!res.ok) throw new Error(String(res.status))
      const found = (await res.json()) as Answer
      setGuess(made)
      setAnswer(found)
      setGuessing(false)
      buzz(made && named(made, found) ? "correct" : "wrong")
      window.scrollTo({ top: 0 })
    } catch {
      setProblem("Couldn't turn the card over. Check your connection and try again.")
    }
  }

  const on = stage === "playing" || stage === "paused"
  const right = !!answer && !!guess && named(guess, answer)
  const light = answer ? (right ? "guitar" : "daylight") : "ink"
  const round = {
    number: 1, phase: "main_guess_open", activePlayerId: "rival", stealPlayerId: null, remainingMs: null, wrongGuesses: [], result: null,
    mixer: true, parts: table.parts ?? {}, mix, stems: table.stems, plays: [], table: null, song: null
  } as PublicRound

  return (
    <Springs>
      <div className="phone night demo" data-phase={on ? "my_turn" : "lobby"} data-light={light}>
        <Scene />
        <header className="night headrail">
          <div className="headrail-row">
            <a href={backUrl} aria-label="BlindJam home"><BrandMark className="h-9 w-9" /></a>
            <p className="min-w-0 flex-1 truncate font-bold">Tester demo</p>
            {on ? (
              <button type="button" className="btn btn-quiet btn-sm" onClick={stage === "playing" ? pause : () => void play()}>
                <Icon name={stage === "playing" ? "player-pause" : "player-play"} className="h-5 w-5" />
                {stage === "playing" ? "Pause" : "Play"}
              </button>
            ) : null}
          </div>
        </header>

        <main className="phone-main">
          <div className="phone-say demo-top">
            {answer && !answer.year ? (
              <Cover url={answer.cover} seed={`${answer.title} ${answer.artist}`} className="demo-cover" />
            ) : (
              <SongCard {...(answer?.year
                ? { state: right ? "won" as const : "face" as const, year: answer.year, title: answer.title, artist: answer.artist, artworkUrl: answer.cover }
                : { state: "hidden" as const })} />
            )}
            <div className="demo-words">
              <StateTitle key={answer ? "answer" : on ? "on" : "off"} className="title-md">
                {answer ? (right ? "You named it" : guess ? "Not this time" : "Here it is") : on ? "Pull it apart" : "One song. Every part."}
              </StateTitle>
              <p className="body">
                {answer
                  ? verdict(guess, answer)
                  : on
                    ? "Switch parts on and off, or play a trick on it. Can you still name it?"
                    : "Take the band apart, bend the sound and name the song."}
              </p>
              {stage === "failed" ? <p className="body font-bold" role="alert">The song didn't load. Check your connection and try again.</p> : null}
              {!on && note ? <p className="body demo-note">{note}</p> : null}
            </div>
          </div>

          {stage === "loading" ? <SlatLoader label="Fetching the parts" /> : null}
          {stage === "ready" || stage === "failed" ? (
            <Dock>
              <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => void play()}>
                <Icon name="player-play" className="h-6 w-6" />
                {stage === "failed" ? "Try again" : "Play the song"}
              </button>
            </Dock>
          ) : null}

          {on ? (
            <>
              <section className="hud-panel hud-dark mixer demo-mixer" data-still={stage === "paused" || undefined} aria-label="Parts of the song">
                <div className="mixer-parts">
                  {SLATS.flatMap((stem) => parts.filter((p) => p.name === stem)).map(({ name, part }, i) => {
                    const choice: StemChoice = { stem: name, part: part ?? undefined }
                    return (
                      <button key={`${name}-${part}`} type="button" className="mixer-part" style={{ "--tone": `var(--color-${name})` } as CSSProperties}
                        aria-pressed={partLevel(name, choice.part, mix) > 0} onClick={() => toggle(choice)}>
                        <span className="mixer-level" aria-hidden="true">
                          {[0, 1, 2, 3].map((bar) => <i key={bar} className="fx-sound" style={{ "--i": bar + i } as CSSProperties} />)}
                        </span>
                        <span className="mixer-name">{choiceName(choice)}</span>
                      </button>
                    )
                  })}
                </div>
                <div className="mixer-foot">
                  <p className="small">{mix.drumsBackAt != null ? `No drums for ${DRUM_BREAK_MS / 1000} seconds` : isOriginal(mix) ? "Everything is on" : "You changed the mix"}</p>
                  <button type="button" className="btn btn-sm" disabled={isOriginal(mix)} onClick={() => { buzz("tap"); setMix(originalMix()) }}>Original mix</button>
                </div>
              </section>

              {guessing && !answer ? (
                <section className="guess-panel">
                  <h2 className="title-sm">What's the song?</h2>
                  <GuessForm key={problem} button="Turn the card over" onSubmit={(text, year) => void reveal({ text, year })} />
                </section>
              ) : (
                <ActionCards round={round} me={PLAYER} send={send} title="Tricks" free />
              )}
              {problem ? <p className="notice notice-bad" role="alert">{problem}</p> : null}

              {answer ? (
                <section className="demo-more">
                  <h2 className="title-sm">In a real game</h2>
                  <p className="body">The TV plays the song and your friends play these tricks on you while the clock runs. Get it wrong and somebody else can steal the points.</p>
                </section>
              ) : null}
              <Dock>
                {answer && moreUrl ? (
                  <div className="dock-pair">
                    <a href={backUrl} className="btn btn-quiet btn-lg">Home</a>
                    <a href={moreUrl} className="btn btn-primary btn-lg">Another song</a>
                  </div>
                ) : answer ? (
                  <a href={backUrl} className="btn btn-primary btn-lg btn-block">Go to BlindJam</a>
                ) : guessing ? (
                  <button type="button" className="btn btn-quiet btn-lg btn-block" onClick={() => setGuessing(false)}>Back to the tricks</button>
                ) : (
                  <div className="dock-pair">
                    <button type="button" className="btn btn-quiet btn-lg" onClick={() => void reveal(null)}>Show me</button>
                    <button type="button" className="btn btn-primary btn-lg" onClick={() => setGuessing(true)}>Name it</button>
                  </div>
                )}
              </Dock>
            </>
          ) : null}
        </main>
        <SlatWipe on={light} tone={light} />
      </div>
    </Springs>
  )
}

/** The same rule as "Name it" on the TV: the title or the artist is enough. */
const named = (guess: Guess, answer: Answer) => isTitle(guess.text, answer.title, true) || checkGuess(guess.text, answer.artist)

function verdict(guess: Guess | null, answer: Answer): string {
  const song = `${answer.title} by ${answer.artist}${answer.year ? `, ${answer.year}` : ""}.`
  if (!guess) return song
  const year = guess.year && answer.year && Number(guess.year) === answer.year ? " And the year is right too." : ""
  return named(guess, answer) ? song + year : `You said ${guess.text}. It's ${song}${year}`
}
