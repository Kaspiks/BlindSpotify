import { useState } from "react"
import { Buddy } from "../../../controller/Buddy"
import { StateTitle } from "../../../controller/StateTitle"
import type { RoomMode } from "../../../domain/phases"
import type { Player } from "../../../domain/types"
import { genId } from "../../../lib/game/initialState"
import { liveRoomActions } from "../../../stores/liveRoomActions"
import { useRoomStore } from "../../../stores/roomStore"
import { CodeTiles } from "../../../ui/CodeTiles"
import { Cover } from "../../../ui/Cover"
import { Icon } from "../../../ui/Icon"
import { CopyButton } from "./CopyButton"

type Props = {
  code: string
  isHost: boolean
  selfId: string | null
  hasPlaylist: boolean
  playlistName: string
  playlistTrackCount: number
  shareUrl: string
  joinQrSvg: string
  mode: RoomMode
  tvUrl: string
}

export function RoomLobby({ code, isHost, selfId, hasPlaylist, playlistName, playlistTrackCount, shareUrl, joinQrSvg, mode, tvUrl }: Props) {
  const status = useRoomStore((s) => s.status)
  const players = useRoomStore((s) => s.players)
  const host = players.find((p) => p.isHost)?.displayName ?? "the host"
  const [name, setName] = useState("")

  if (status !== "lobby" && status !== "countdown") return null

  const addGuest = () => {
    const p: Player = {
      id: genId("p"),
      displayName: name.trim() || "Player",
      isHost: false,
      isConnected: true,
      presence: mode === "offline" ? "local" : "remote",
      score: 0
    }
    if (liveRoomActions.addPlayer(p)) setName("")
  }

  return (
    <main className="live-lobby">
      <section className="live-invite">
        <StateTitle className="title-lg">{mode === "offline" ? "One phone, everyone plays" : "Get everyone in"}</StateTitle>
        <CodeTiles code={code} className="live-code" />
        {mode !== "offline" ? (
          <>
            {joinQrSvg ? (
              // Made by our own server from the room's link (ApplicationHelper#room_join_qr_svg).
              <div className="live-qr" role="img" aria-label="QR code to join this room" dangerouslySetInnerHTML={{ __html: joinQrSvg }} />
            ) : null}
            <p className="body live-address">
              Scan the code, or open <strong>{shareUrl.replace(/^https?:\/\//, "")}</strong>
            </p>
            <CopyButton text={shareUrl} label="Copy the link" className="btn btn-primary live-copy" />
          </>
        ) : null}
      </section>

      <section className="live-seats">
        {hasPlaylist ? (
          <div className="live-playlist">
            <Cover url={null} seed={playlistName} className="w-16 shrink-0" />
            <div className="min-w-0">
              <p className="title-sm">{playlistName}</p>
              <p className="small text-fg-soft">
                {playlistTrackCount} {playlistTrackCount === 1 ? "song" : "songs"}
              </p>
            </div>
          </div>
        ) : mode === "online" ? (
          <p className="notice notice-bad">
            <Icon name="alert-circle" />
            This room has no playlist, so no song can play. Make a new room and pick one.
          </p>
        ) : null}

        <div>
          <h2 className="title-md mb-4">
            {players.length} {players.length === 1 ? "player" : "players"}
          </h2>
          <ul className="others" aria-live="polite">
            {players.map((p) => (
              <li key={p.id} className="fx-enter">
                <Buddy player={{ id: p.id, name: p.displayName }} mood="idle" className="row-buddy is-still" />
                <span className="flex min-w-0 flex-1 gap-1.5 font-bold">
                  <span className="truncate">{p.displayName}</span>
                  {p.id === selfId ? <span className="flex-none font-medium text-fg-soft">you</span> : null}
                </span>
                {p.isHost ? <span className="tag">Host</span> : null}
                {!p.isHost && isHost ? (
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => liveRoomActions.removePlayer(p.id)}>
                    Remove<span className="sr-only"> {p.displayName}</span>
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>

        {/* Players without a phone, on this device only. Everyone else joins with the link. */}
        {mode === "offline" ? (
          <form
            className="flex items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              addGuest()
            }}
          >
            <label className="field min-w-0 flex-1">
              <span className="field-label">Player name</span>
              <input className="field-input" value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="submit" className="btn">
              Add
            </button>
          </form>
        ) : null}

        <div className="dock">
          {isHost ? (
            <>
              <button type="button" className="btn btn-primary btn-lg btn-block" disabled={players.length < 1} onClick={() => liveRoomActions.startGame()}>
                Start game
              </button>
              {tvUrl && hasPlaylist && mode === "online" ? (
                <a href={tvUrl} className="btn btn-quiet btn-block">
                  <Icon name="device-tv" className="h-5 w-5" />
                  Use this screen as the TV
                </a>
              ) : null}
            </>
          ) : (
            <p className="body font-bold" role="status">
              {host} starts the game.
            </p>
          )}
        </div>
      </section>
    </main>
  )
}
