import { useCallback, useState, type CSSProperties, type ReactNode } from "react"
import { Buddy, type Mood } from "../../../controller/Buddy"
import { GuessForm } from "../../../controller/GuessForm"
import { fitOf, longestWord, StateTitle } from "../../../controller/StateTitle"
import { StealKey } from "../../../controller/StealTarget"
import type { CardPayload, Player, Round } from "../../../domain/types"
import { useGuessPermissions } from "../../../hooks/useGuessPermissions"
import { useStealPermissions } from "../../../hooks/useStealPermissions"
import { useGameStore } from "../../../stores/gameStore"
import { liveRoomActions } from "../../../stores/liveRoomActions"
import { useRoomStore } from "../../../stores/roomStore"
import { getSessionPlayerId } from "../../../stores/sessionContext"
import { useUiStore } from "../../../stores/uiStore"
import { Blind } from "../../../ui/Blind"
import { Cover } from "../../../ui/Cover"
import { Icon } from "../../../ui/Icon"
import { SlatLoader } from "../../../ui/SlatLoader"
import { AudioRail } from "./AudioRail"
import { Standings } from "./Standings"
import { TimeSlats, clock } from "./TimeSlats"
import { useRemainingMs } from "./timerContext"

/** One round: the blind with the song behind it, and next to it what this player can do now. */
export function TrackCard({ isHost, canScan }: { isHost: boolean; canScan: boolean }) {
  const round = useGameStore((s) => s.currentRound)
  const status = useRoomStore((s) => s.status)
  const players = useRoomStore((s) => s.players)
  const selfId = getSessionPlayerId()
  const [playing, setPlaying] = useState(false)
  const onPlaying = useCallback((p: boolean) => setPlaying(p), [])

  if (!round) return null

  const { card, phase } = round
  const revealed = phase === "resolved" || status === "round_result"
  const nameOf = (id: string | null | undefined) => players.find((p) => p.id === id)?.displayName ?? "Player"
  const words = revealed ? null : stageWords(round, selfId, nameOf)
  const won = revealed && !!selfId && round.result?.winnerPlayerId === selfId
  const url = phase !== "loading_track" ? card?.deezerPreviewUrl : undefined

  return (
    <main className="live-round" data-phase={revealed ? "resolved" : phase} data-light={lightOf(round, selfId, revealed, won)}>
      <section className="live-stage" data-playing={playing || undefined} data-revealed={revealed || undefined}>
        <Blind open={revealed} className="live-blind">
          <Answer card={card} />
        </Blind>
        {words ? (
          <h1 className="stage-call" key={words.join()}>
            {words.map((w) => (
              <span key={w} data-long={w.length > 12 || undefined} style={{ "--n": Math.max(w.length, 6) } as CSSProperties}>
                {w}{" "}
              </span>
            ))}
          </h1>
        ) : null}
        {revealed ? null : <Crew round={round} players={players} />}
      </section>
      {url ? <AudioRail url={url} onPlaying={onPlaying} /> : <div className="night audio-rail" aria-hidden="true" />}

      <section className="live-panel" key={`${round.number}-${revealed ? "resolved" : phase}`}>
        {revealed ? (
          <RoundResult round={round} players={players} won={won} isHost={isHost} />
        ) : (
          <Controls round={round} selfId={selfId} nameOf={nameOf} canScan={canScan} />
        )}
      </section>

      <section className="live-scores">
        <h2 className="title-sm mb-3">Scores</h2>
        <Standings
          selfId={selfId}
          activeId={revealed ? null : (round.stealLockedPlayerId ?? round.activePlayerId)}
          players={players.map((p) => ({ id: p.id, name: p.displayName, score: p.score }))}
        />
      </section>
    </main>
  )
}

/** Everyone stands in front of the blind. The one whose move it is steps forward. */
function Crew({ round, players }: { round: Round; players: Player[] }) {
  const up = round.phase === "steal_open" ? null : (round.stealLockedPlayerId ?? round.activePlayerId)
  const mood = (p: Player): Mood => {
    if (round.phase === "steal_open") return p.id === round.activePlayerId ? "sad" : "stealing"
    if (p.id === round.stealLockedPlayerId) return "stealing"
    return p.id === round.activePlayerId && !round.stealLockedPlayerId ? "guessing" : "listening"
  }
  return (
    <div className="crew" aria-hidden="true" data-many={players.length > 6 || undefined}>
      {players.map((p) => (
        <Buddy key={p.id} player={{ id: p.id, name: p.displayName }} mood={mood(p)} className={`crew-buddy ${p.id === up ? "is-up" : ""}`} />
      ))}
    </div>
  )
}

/** The call on the stage, one line each. */
function stageWords(round: Round, selfId: string | null, nameOf: (id: string | null) => string): string[] {
  const mine = !!selfId && round.activePlayerId === selfId
  switch (round.phase) {
    case "loading_track":
      return ["Finding", "a song"]
    case "waiting_for_scan":
      return ["Scan", "a card"]
    case "scanned":
      return ["Here it", "comes"]
    case "steal_open":
      return mine ? ["Not it"] : ["Steal it"]
    case "steal_locked":
      return round.stealLockedPlayerId === selfId ? ["Your", "steal"] : [nameOf(round.stealLockedPlayerId), "is stealing"]
    default:
      return mine ? ["What", "is it?"] : [nameOf(round.activePlayerId), "is guessing"]
  }
}

/** The colour of the lights for this player, as on the phones in a TV game. */
function lightOf(round: Round, selfId: string | null, revealed: boolean, won: boolean): string {
  if (revealed) return won ? "guitar" : "daylight"
  const mine = !!selfId && round.activePlayerId === selfId
  if (round.phase === "main_guess_open" && mine) return "bass"
  if (round.phase === "steal_open" && !mine && selfId) return "drums"
  if (round.phase === "steal_locked" && round.stealLockedPlayerId === selfId) return "drums"
  return "ink"
}

function Answer({ card }: { card: CardPayload | null }) {
  return (
    <div className="live-answer">
      <Cover url={card?.artworkUrl} seed={card?.cardId ?? "song"} className="live-answer-cover" />
      <div className="live-answer-words">
        {card?.year ? <p className="live-answer-year">{card.year}</p> : null}
        <StateTitle className="title-lg">{card?.title ?? "No title"}</StateTitle>
        <p className="title-sm">{card?.artist ?? "Unknown artist"}</p>
        {card?.albumName ? <p className="body text-fg-soft">{card.albumName}</p> : null}
      </div>
    </div>
  )
}

function Controls({ round, selfId, nameOf, canScan }: { round: Round; selfId: string | null; nameOf: (id: string | null) => string; canScan: boolean }) {
  const { canGuess } = useGuessPermissions()
  const { canClaim, canSubmit } = useStealPermissions()
  const openQrDrawer = useUiStore((s) => s.openQrDrawer)
  const mine = !!selfId && round.activePlayerId === selfId
  const active = nameOf(round.activePlayerId)
  const lastWrong = round.guesses.filter((g) => g.isCorrect === false).at(-1)
  const missed = lastWrong ? (
    <p className="body">
      {lastWrong.playerId === selfId ? "You" : nameOf(lastWrong.playerId)} said “{lastWrong.text}”.
    </p>
  ) : (
    <p className="body">{mine ? "Your time ran out." : `${active} ran out of time.`}</p>
  )

  switch (round.phase) {
    case "loading_track":
      return <SlatLoader label="Loading the song" />
    case "waiting_for_scan":
      return (
        <>
          <p className="body">{canScan ? "Draw a card and put it on the table." : `${active} draws a card.`}</p>
          {canScan ? (
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => openQrDrawer()}>
              <Icon name="qrcode" />
              Add a card
            </button>
          ) : null}
        </>
      )
    case "scanned":
      return <SlatLoader label="Starting the song" />
    case "main_guess_open":
      return canGuess && selfId ? (
        <>
          <Clock round={round} label="Your turn" total={round.card?.listenSeconds ?? 45} />
          <GuessForm button="Lock in guess" onSubmit={(text, year) => void liveRoomActions.submitMainGuess(selfId, text, year ?? "")} />
        </>
      ) : (
        <>
          <Clock round={round} label="Listen" total={round.card?.listenSeconds ?? 45} />
          <p className="body">{selfId ? `Know it? Keep quiet. If ${active} misses, you can steal.` : `${active} is naming the song.`}</p>
        </>
      )
    case "steal_open":
      return (
        <>
          <Clock round={round} label={mine ? "Missed" : "Up for grabs"} total={20} />
          {missed}
          {canClaim && selfId ? (
            <StealKey onSteal={() => void liveRoomActions.claimSteal(selfId)} />
          ) : (
            <p className="body text-fg-soft">{mine ? "The others can steal the points now." : "Waiting for somebody to steal."}</p>
          )}
        </>
      )
    case "steal_locked":
      return canSubmit && selfId ? (
        <>
          <Clock round={round} label="One guess" total={20} />
          <GuessForm button="Lock in steal" onSubmit={(text, year) => void liveRoomActions.submitStealGuess(selfId, text, year ?? "")} />
        </>
      ) : (
        <>
          <Clock round={round} label="One guess" total={20} />
          <p className="body">{mine ? "Hope they miss." : "If they miss, the steal opens again."}</p>
        </>
      )
    default:
      return null
  }
}

function Clock({ round, label, total }: { round: Round; label: string; total: number }) {
  const ms = useRemainingMs()
  const seconds = ms == null ? null : Math.ceil(ms / 1000)
  return (
    <div className="live-clock" data-urgent={(seconds != null && seconds <= 10) || undefined}>
      <div className="live-call">
        <p className="title-sm">{label}</p>
        {seconds != null ? (
          <p role="timer" className="live-clock-time">
            <span key={seconds <= 10 ? seconds : "calm"} className={seconds <= 10 ? "beat" : undefined}>
              {clock(seconds)}
            </span>
          </p>
        ) : null}
      </div>
      <TimeSlats seconds={seconds} phaseKey={`${round.number}-${round.phase}`} total={total} />
    </div>
  )
}

function RoundResult({ round, players, won, isHost }: { round: Round; players: Player[]; won: boolean; isHost: boolean }) {
  const yearBonus = useRoomStore((s) => s.settings.pointsYearGuessBonus)
  const result = round.result
  const winner = players.find((p) => p.id === result?.winnerPlayerId)
  const host = players.find((p) => p.isHost)?.displayName ?? "the host"
  const points = winner && result ? (result.pointsAwarded[winner.id] ?? 0) : 0
  const stole = result?.kind === "steal_correct"
  const d = result?.matchDetail
  const got = d ? [d.titleMatched && "the title", d.artistMatched && "the artist"].filter(Boolean).join(" and ") : ""

  const who = winner ?? players.find((p) => p.id === round.activePlayerId)
  let say: ReactNode = "Nobody got it"
  if (winner) say = `${won ? "You" : winner.displayName} ${stole ? "stole it" : "got it"}`

  return (
    <>
      <div role="status" className="live-call result-say">
        <Buddy player={who ? { id: who.id, name: who.displayName } : null} mood={winner ? "happy" : "sad"} className="result-buddy" />
        <div className="result-words">
        {winner ? <p className={`points-won ${won ? "fx-accept" : ""}`}>+{points}</p> : null}
        <p className="title-md" data-fit={fitOf(longestWord(say))} style={{ "--n": longestWord(say) } as CSSProperties}>
          {say}
        </p>
        {got ? (
          <p className="body mt-2">
            For {got}
            {d?.yearMatched ? `, with ${yearBonus} for the year` : ""}.
          </p>
        ) : null}
        </div>
      </div>
      {isHost ? (
        <div className="grid gap-3">
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => liveRoomActions.startTurnFromResult()}>
            Next round
          </button>
          <button type="button" className="btn btn-quiet btn-block" onClick={() => liveRoomActions.finishGame()}>
            End game
          </button>
        </div>
      ) : (
        <p className="body">{host} starts the next round.</p>
      )}
    </>
  )
}
