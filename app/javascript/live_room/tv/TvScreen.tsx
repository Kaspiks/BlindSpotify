import { useEffect, useState } from "react"
import { useSoundSwitch, usePressFeedback, useStage, type StageScene } from "../fx"
import { SlatLoader } from "../ui"
import { hasWinner, isCardGame, songStems } from "./engine"
import { CardGame } from "./CardGame"
import { Finished } from "./Finished"
import { Guessing, onStage } from "./Guessing"
import { useSecondsLeft, useWakeLock } from "./hooks"
import { CardRoster, Clock, JoinCode, Roster, SoundSwitch } from "./Hud"
import { Lobby } from "./Lobby"
import { Message, PRIMARY } from "./parts"
import { Reveal } from "./Reveal"
import { Scene } from "./Scene"
import { StealShout, TurnShout } from "./Shout"
import { ANSWER_SEC, CHALLENGE_SEC } from "./table"
import { createTvRuntime, type TvConfig, type TvRuntime } from "./tvRuntime"
import { useCast } from "./useCast"
import { useLevels } from "./useLevels"
import { useMoments } from "./useMoments"
import { useRemote } from "./useRemote"

export type TvScreenProps = TvConfig & {
  shareUrl: string
  joinQrSvg: string
  backUrl: string
  playlistName: string
  playlistTrackCount: number
  /** Songs that can be used in the card modes, which need a year. */
  playlistDatedCount: number
}

export type TvPhase = "moved" | "lobby" | "finding" | "guessing" | "steal" | "reveal" | "finished"

const SCENE: Record<TvPhase, StageScene> = {
  moved: "loading",
  lobby: "lobby",
  finding: "loading",
  guessing: "guess",
  steal: "steal",
  reveal: "reveal",
  finished: "finish"
}

export function TvScreen(props: TvScreenProps) {
  const [runtime, setRuntime] = useState<TvRuntime | null>(null)
  useWakeLock()

  useEffect(() => {
    const r = createTvRuntime(props)
    setRuntime(r)
    return () => r.dispose()
  }, [props.code])

  return runtime ? <Screen runtime={runtime} {...props} /> : null
}

/** Three layers: the lit stage at the back, the characters on it, and the panels in front. */
function Screen({ runtime, ...props }: TvScreenProps & { runtime: TvRuntime }) {
  const { session, online, connected, soundBlocked, songError, replaced } = runtime.store()
  const { room, game, plays, mix } = session
  const { players, settings } = room
  const round = game.currentRound
  const cardGame = isCardGame(session)
  const stage = useStage()
  const sound = useSoundSwitch()
  usePressFeedback()

  const phase: TvPhase = replaced
    ? "moved"
    : room.status === "lobby"
      ? "lobby"
      : room.status === "finished" || !round
        ? "finished"
        : round.phase === "resolved"
          ? "reveal"
          : round.phase === "steal_open" || round.phase === "steal_locked"
            ? "steal"
            : round.phase === "loading_track"
              ? "finding"
              : "guessing"

  const { wrong } = useMoments(phase, round, players, plays, cardGame)
  /** A wrong answer is seen for a moment before the stage turns red. Only the picture waits, not the game. */
  const shown: TvPhase = phase === "steal" && wrong && round!.guesses.length === 1 ? "guessing" : phase
  const running = phase === "finding" || phase === "guessing" || phase === "steal"
  const playing = (phase === "guessing" || phase === "steal") && !soundBlocked && !songError
  const levels = useLevels(runtime.readLevels, playing)

  const seconds = useSecondsLeft(running ? game.phaseDeadlineAt : null)
  const intensity = seconds == null || seconds > 10 ? 0 : seconds > 5 ? 0.5 : 1

  const front = stage.shakeRef
  useRemote(front)
  const in3d = stage.supported === true
  const cast = useCast(front, in3d)

  return (
    <div className="tv night" data-phase={shown} data-game={cardGame ? "cards" : undefined} data-players={in3d ? "3d" : undefined}>
      <Scene
        cast={cast}
        scene={cardGame && shown === "guessing" ? "table" : SCENE[shown]}
        stage={stage}
        levels={levels}
        playing={playing}
        stems={phase === "guessing" || phase === "steal" ? songStems(session) : []}
        mix={mix}
        intensity={intensity}
      />

      <div className="tv-front" ref={front}>
        {phase === "moved" ? (
          <Message icon="external-link" title="This game moved to another screen" text="It is still running there.">
            <button type="button" className={PRIMARY} autoFocus onClick={() => window.location.reload()}>
              Bring it back here
            </button>
          </Message>
        ) : phase === "lobby" ? (
          <Lobby {...props} session={session} online={online} act={runtime.act} />
        ) : phase === "finished" ? (
          <Finished session={session} backUrl={props.backUrl} onAgain={() => runtime.act({ kind: "play_again" })} />
        ) : cardGame ? (
          <CardGame
            key={round!.id}
            session={session}
            phase={phase}
            trouble={{ soundBlocked, songError, onRetry: runtime.retrySong }}
            levels={levels}
            playing={playing}
            winnerNext={hasWinner(session)}
            onNext={() => runtime.act({ kind: "next_round" })}
            onFinish={() => runtime.act({ kind: "finish_game" })}
          />
        ) : phase === "reveal" ? (
          <Reveal
            key={round!.id}
            round={round!}
            players={players}
            history={game.roundHistory}
            yearBonus={settings.pointsYearGuessBonus}
            onNext={() => runtime.act({ kind: "next_round" })}
            onFinish={() => runtime.act({ kind: "finish_game" })}
          />
        ) : (
          <Guessing
              round={round!}
              players={players}
              plays={plays}
              wrong={wrong}
              soundBlocked={soundBlocked}
              songError={songError}
              playlistName={props.playlistName}
              levels={levels}
              playing={playing}
              onRetry={runtime.retrySong}
            />
        )}

        {running ? (
          <Clock
            deadline={game.phaseDeadlineAt}
            limit={
              phase === "steal"
                ? cardGame ? CHALLENGE_SEC : settings.stealTimeLimitSec
                : round?.card?.listenSeconds ?? (cardGame ? ANSWER_SEC : settings.guessTimeLimitSec)
            }
            waiting={phase === "finding" && !songError}
          />
        ) : null}
        {cardGame && running ? <JoinCode code={props.code} joinQrSvg={props.joinQrSvg} /> : null}

        {!running && phase !== "reveal" ? null : cardGame ? (
          <CardRoster session={session} phase={phase} online={online} />
        ) : (
          <Roster
            players={players}
            round={round!}
            history={game.roundHistory}
            phase={phase}
            onStage={phase === "reveal" ? (round!.result?.winnerPlayerId ?? round!.activePlayerId) : onStage(round!)}
            online={online}
            code={props.code}
            joinQrSvg={props.joinQrSvg}
          />
        )}

        {(phase === "finding" || phase === "guessing") && !songError && !soundBlocked ? (
          <TurnShout key={`turn ${round!.id}`} round={round!} players={players} finding={phase === "finding"} />
        ) : null}
        {shown === "steal" && round!.phase === "steal_open" ? <StealShout key={`steal ${round!.id}`} text={cardGame ? "Is it wrong?" : undefined} /> : null}

        {phase === "moved" ? null : <SoundSwitch {...sound} />}
        {!connected && phase !== "moved" ? <SlatLoader className="tv-connecting" label="Connecting to the phones…" /> : null}
      </div>
    </div>
  )
}
