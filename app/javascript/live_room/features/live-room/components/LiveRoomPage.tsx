import { useEffect } from "react"
import type { RailsRoomSnapshot } from "../../../lib/realtime/mapRailsSnapshot"
import type { LiveRoomBootstrapConfig } from "../../../stores/liveRoomBootstrap"
import {
  fetchInitialState,
  initLiveRoomFromDom,
  setRandomTrackUrl
} from "../../../stores/liveRoomActions"
import { setSessionPlayerId } from "../../../stores/sessionContext"
import { useGameStore } from "../../../stores/gameStore"
import { useRoomStore } from "../../../stores/roomStore"
import { getSessionPlayerId } from "../../../stores/sessionContext"
import { LiveRoomTimerProvider } from "./timerContext"
import { QrScanDrawer } from "./QrScanDrawer"
import { RoomLobby } from "./RoomLobby"
import { TrackCard } from "./TrackCard"
import { GameFinished } from "./GameFinished"
import { ConnectionStatusBadge } from "./ConnectionStatusBadge"
import { CopyButton } from "./CopyButton"
import { Toasts } from "./Toasts"
import { buzz, usePhaseChange, usePressFeedback } from "../../../fx"
import { BrandMark } from "../../../ui/BrandMark"
import { Springs } from "../../../controller/gestures"
import { Icon } from "../../../ui/Icon"
import { SlatMeter } from "../../../ui/SlatMeter"

export type LiveRoomPageProps = {
  bootstrap: LiveRoomBootstrapConfig
  stateUrl: string
  cableUrl: string | null
  csrfToken: string
  shareUrl: string
  backUrl: string
  revealUrl: string
  nextUrl: string
  hasTrackOnServer: boolean
  initialSnapshot: RailsRoomSnapshot | null
  origin: string
  randomTrackUrl: string
  hasPlaylist: boolean
  playlistName: string
  playlistTrackCount: number
  tvUrl: string
  /** The room link as a QR code. */
  joinQrSvg: string
}

export function LiveRoomPage({
  bootstrap,
  stateUrl,
  cableUrl,
  csrfToken,
  shareUrl,
  backUrl,
  revealUrl,
  nextUrl,
  hasTrackOnServer,
  initialSnapshot,
  origin,
  randomTrackUrl,
  hasPlaylist,
  playlistName,
  playlistTrackCount,
  tvUrl,
  joinQrSvg
}: LiveRoomPageProps) {
  const status = useRoomStore((s) => s.status)
  const mode = useRoomStore((s) => s.mode)
  const roundNumber = useGameStore((s) => s.currentRoundNumber)
  const maxRounds = useRoomStore((s) => s.settings.maxRounds)
  const activePlayerId = useGameStore((s) => s.currentRound?.activePlayerId)
  const roundPhase = useGameStore((s) => s.currentRound?.phase)
  const selfId = getSessionPlayerId()

  const winnerId = useGameStore((s) => s.currentRound?.result?.winnerPlayerId)
  const mine = !!selfId && activePlayerId === selfId
  usePressFeedback()
  usePhaseChange(status === "in_round" || status === "round_result" ? roundPhase : status, (_, next) => {
    if (next === "main_guess_open" && mine) buzz("turn")
    if (next === "steal_open") buzz(mine ? "wrong" : "steal")
    if (next === "resolved" && selfId && winnerId === selfId) buzz("correct")
  })

  const canScan =
    mode !== "online" &&
    status === "in_round" &&
    roundPhase === "waiting_for_scan" &&
    (bootstrap.isHost || (!!activePlayerId && !!selfId && activePlayerId === selfId))

  useEffect(() => {
    const self =
      bootstrap.selfPlayerId ?? (bootstrap.isHost ? bootstrap.hostId : null)
    setSessionPlayerId(self)
    setRandomTrackUrl(randomTrackUrl || null)
    const cfg: LiveRoomBootstrapConfig = {
      ...bootstrap,
      initialSnapshot: initialSnapshot ?? bootstrap.initialSnapshot ?? null
    }
    const cleanup = initLiveRoomFromDom(cfg, cableUrl)
    if (bootstrap.mode !== "offline") {
      void fetchInitialState(stateUrl)
    }
    return () => {
      cleanup()
      setSessionPlayerId(null)
      setRandomTrackUrl(null)
    }
  }, [
    bootstrap.code,
    bootstrap.mode,
    bootstrap.hostId,
    bootstrap.hostDisplayName,
    bootstrap.isHost,
    bootstrap.roomNumericId,
    bootstrap.selfPlayerId,
    stateUrl,
    cableUrl,
    initialSnapshot,
    randomTrackUrl
  ])

  const playing = status === "in_round" || status === "round_result"

  return (
    <Springs>
    <LiveRoomTimerProvider>
      <div className="live night" data-status={status} data-phase={roundPhase}>
        <header className="night headrail live-rail">
          <div className="headrail-row">
            <a href={backUrl} className="btn btn-quiet btn-icon btn-sm" aria-label="Leave the room">
              <Icon name="arrow-left" className="h-5 w-5" />
            </a>
            <BrandMark className="live-rail-mark" />
            <p className="min-w-0 flex-1">
              <span className="small block text-fg-soft">Room {bootstrap.code}</span>
              <span className="block truncate font-bold">
                {playing ? `Round ${roundNumber}${maxRounds > 0 ? ` of ${maxRounds}` : ""}` : status === "finished" ? "Final result" : "Getting ready"}
              </span>
            </p>
            <ConnectionStatusBadge />
            {playing && mode !== "offline" ? <CopyButton text={shareUrl} label="Copy link" className="btn btn-quiet btn-sm live-rail-copy" /> : null}
          </div>
          {maxRounds > 0 && playing ? <SlatMeter value={roundNumber} max={maxRounds} label="Rounds played" /> : null}
        </header>

        {status === "lobby" || status === "countdown" ? (
          <RoomLobby
            code={bootstrap.code}
            isHost={bootstrap.isHost}
            selfId={bootstrap.selfPlayerId ?? selfId}
            hasPlaylist={hasPlaylist}
            playlistName={playlistName}
            playlistTrackCount={playlistTrackCount}
            shareUrl={shareUrl}
            joinQrSvg={joinQrSvg}
            mode={mode}
            tvUrl={tvUrl}
          />
        ) : status === "finished" ? (
          <GameFinished backUrl={backUrl} />
        ) : (
          <TrackCard isHost={bootstrap.isHost} canScan={canScan} />
        )}
      </div>

      <QrScanDrawer origin={origin} />
      <Toasts />
    </LiveRoomTimerProvider>
    </Springs>
  )
}
