import { createRoot } from "react-dom/client"
import type { LiveRoomBootstrapConfig } from "./stores/liveRoomBootstrap"
import { ControllerPage } from "./controller/ControllerPage"
import { DemoPage, type DemoPart } from "./demo/DemoPage"
import { LiveRoomPage } from "./features/live-room/components/LiveRoomPage"
import { TvScreen } from "./tv/TvScreen"

function mount() {
  const el = document.getElementById("live-room-root")
  if (!el) return

  if (el.dataset.role === "demo") {
    createRoot(el).render(
      <DemoPage
        parts={JSON.parse(el.dataset.parts || "[]") as DemoPart[]}
        seconds={Number(el.dataset.seconds) || 0}
        note={el.dataset.note ?? ""}
        revealUrl={el.dataset.revealUrl ?? ""}
        csrfToken={el.dataset.csrfToken ?? ""}
        backUrl={el.dataset.backUrl ?? "/"}
        moreUrl={el.dataset.moreUrl}
      />
    )
    return
  }

  const code = el.dataset.roomCode ?? ""
  const roomNumericId = el.dataset.roomId ?? ""
  const hostId = el.dataset.hostId ?? "host_local"
  const hostDisplayName = el.dataset.hostDisplayName ?? "Host"
  const isHost = el.dataset.isHost === "true"
  const selfPlayerId = el.dataset.playerId?.trim() || null
  const mode = (el.dataset.roomMode as LiveRoomBootstrapConfig["mode"]) || "online"
  const stateUrl = el.dataset.stateUrl ?? ""
  const metaCable = document.querySelector('meta[name="action-cable-url"]')?.getAttribute("content")
  const cableUrl = metaCable?.trim() || el.dataset.cableUrl?.trim() || null
  const csrfToken = el.dataset.csrfToken ?? ""
  const shareUrl = el.dataset.shareUrl ?? ""
  const backUrl = el.dataset.backUrl ?? "/"
  const revealUrl = el.dataset.revealUrl ?? ""
  const nextUrl = el.dataset.nextUrl ?? ""
  const hasTrackOnServer = el.dataset.hasTrack === "true"
  const origin = el.dataset.origin ?? window.location.origin
  const randomTrackUrl = el.dataset.randomTrackUrl || ""
  const hasPlaylist = el.dataset.hasPlaylist === "true"
  const playlistName = el.dataset.playlistName || ""
  const playlistTrackCount = parseInt(el.dataset.playlistTrackCount || "0", 10)

  const role = el.dataset.role
  const token = el.dataset.roomToken ?? ""
  const tvUrl = el.dataset.tvUrl ?? ""

  if (role === "tv" && cableUrl) {
    createRoot(el).render(
      <TvScreen
        code={code}
        roomId={roomNumericId}
        token={token}
        cableUrl={cableUrl}
        randomTrackUrl={randomTrackUrl}
        hasStems={el.dataset.hasStems === "true"}
        shareUrl={shareUrl}
        joinQrSvg={el.dataset.joinQr ?? ""}
        backUrl={backUrl}
        playlistName={playlistName}
        playlistTrackCount={playlistTrackCount}
        playlistDatedCount={parseInt(el.dataset.playlistDatedCount || "0", 10)}
      />
    )
    return
  }

  if (role === "controller" && cableUrl && selfPlayerId) {
    createRoot(el).render(
      <ControllerPage
        code={code}
        token={token}
        cableUrl={cableUrl}
        selfId={selfPlayerId}
        joinUrl={`/r/${code}/join`}
        tvUrl={tvUrl}
      />
    )
    return
  }

  const bootstrap: LiveRoomBootstrapConfig = {
    roomNumericId,
    code,
    mode,
    hostId,
    hostDisplayName,
    selfPlayerId,
    isHost,
    initialSnapshot: null
  }

  const root = createRoot(el)
  root.render(
    <LiveRoomPage
      bootstrap={bootstrap}
      stateUrl={stateUrl}
      cableUrl={cableUrl}
      csrfToken={csrfToken}
      shareUrl={shareUrl}
      backUrl={backUrl}
      revealUrl={revealUrl}
      nextUrl={nextUrl}
      hasTrackOnServer={hasTrackOnServer}
      initialSnapshot={null}
      origin={origin}
      randomTrackUrl={randomTrackUrl}
      hasPlaylist={hasPlaylist}
      playlistName={playlistName}
      playlistTrackCount={playlistTrackCount}
      tvUrl={tvUrl}
      joinQrSvg={el.dataset.joinQr ?? ""}
    />
  )
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount)
} else {
  mount()
}
