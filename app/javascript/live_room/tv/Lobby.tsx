import { type CSSProperties } from "react"
import { useArrivals } from "../fx"
import { BrandMark, CodeTiles, Icon } from "../ui"
import { captainId, type TvSession } from "./engine"
import { Jam } from "./Jam"
import { ModePicker } from "./ModePicker"
import { Name } from "./Name"
import { PRIMARY, QrCode } from "./parts"
import type { TvIntent } from "./protocol"
import type { TvScreenProps } from "./TvScreen"

/** Empty spots on the floor show there is still room; more players than this are counted instead. */
const SPOTS = 6
const MOST = 12

export function Lobby({
  code,
  shareUrl,
  joinQrSvg,
  randomTrackUrl,
  playlistName,
  playlistTrackCount,
  playlistDatedCount,
  session,
  online,
  act
}: TvScreenProps & { session: TvSession; online: ReadonlySet<string>; act: (intent: TvIntent) => void }) {
  const { players } = session.room
  const arrived = useArrivals(players.map((p) => p.id))
  const captain = players.find((p) => p.id === captainId(players))
  const named = players.length > MOST ? players.slice(0, MOST - 1) : players
  const uncounted = players.length - named.length
  const songs = playlistTrackCount === 1 ? "1 song" : `${playlistTrackCount} songs`

  return (
    <main className="tv-lobby">
      <section className="tv-lobby-scan">
        <p className="tv-logo hud-title">
          <BrandMark /> BlindJam
        </p>
        {randomTrackUrl ? (
          <p className="tv-lobby-list hud-chip hud-dark">
            <Icon name="playlist" />
            <b>{playlistName}</b> <span>{songs}</span>
          </p>
        ) : null}
        <div className="hud-panel hud-white">
          <QrCode svg={joinQrSvg} />
          <p>
            Scan with your phone, or open
            <b>{shareUrl.replace(/^https?:\/\//, "")}</b>
          </p>
        </div>
      </section>

      <section className="tv-lobby-room">
        <h1 aria-label={`Room code ${[...code].join(" ")}`}>
          <CodeTiles code={code} />
        </h1>
        {randomTrackUrl ? (
          <ModePicker mode={session.mode} target={session.target} dated={playlistDatedCount} players={players.length} act={act} />
        ) : null}

        <ul className="tv-crowd" data-many={players.length > SPOTS || undefined} aria-label="Players">
          {named.map((p, i) => (
            <li
              key={p.id}
              className={arrived.has(p.id) ? "tv-drop" : ""}
              data-away={!online.has(p.id) || undefined}
              style={{ "--i": i } as CSSProperties}
            >
              {/* Two rows would hide each other on the stage floor, so a crowd stays on the page. */}
              <Jam name={p.displayName} cast={players.length <= SPOTS || undefined} />
              <div className="hud-panel tv-plate">
                <Name>{p.displayName}</Name>
                {online.has(p.id) ? null : <small>away</small>}
              </div>
            </li>
          ))}
          {uncounted > 0 ? (
            <li className="tv-uncounted">
              <div className="hud-panel tv-plate">and {uncounted} more</div>
            </li>
          ) : null}
          {Array.from({ length: Math.max(0, SPOTS - players.length) }, (_, i) => (
            <li key={`free-${i}`} data-free aria-hidden="true" />
          ))}
        </ul>

        <footer data-line>
          {!randomTrackUrl ? (
            <p className="hud-panel hud-bass">This room has no playlist. Make a new room and pick one.</p>
          ) : !players.length ? (
            <p className="hud-panel hud-bass">You play on your phone. Scan the code with it to join.</p>
          ) : (
            <>
              <button type="button" className={PRIMARY} autoFocus onClick={() => act({ kind: "start_game" })}>
                Start the game
              </button>
              {captain ? <p className="hud-panel hud-dark">{captain.displayName} can also start it from their phone.</p> : null}
            </>
          )}
        </footer>
      </section>
    </main>
  )
}
