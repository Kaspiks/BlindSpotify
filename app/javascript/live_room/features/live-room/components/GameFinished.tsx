import { useEffect } from "react"
import { Buddy } from "../../../controller/Buddy"
import { StateTitle } from "../../../controller/StateTitle"
import { liveRoomActions } from "../../../stores/liveRoomActions"
import { useGameStore } from "../../../stores/gameStore"
import { useRoomStore } from "../../../stores/roomStore"
import { getSessionPlayerId } from "../../../stores/sessionContext"
import { useSlatBurst } from "../../../fx"
import { ordinal, placeOf, Standings, type Standing } from "./Standings"

export function GameFinished({ backUrl }: { backUrl: string }) {
  const players = useRoomStore((s) => s.players)
  const roundHistory = useGameStore((s) => s.roundHistory)
  const selfId = getSessionPlayerId()
  const me = players.find((p) => p.id === selfId)

  const best = Math.max(0, ...players.map((p) => p.score))
  const winners = best > 0 ? players.filter((p) => p.score === best) : []
  const iWon = !!me && winners.includes(me)

  const burst = useSlatBurst()
  useEffect(() => {
    if (iWon) burst({ pieces: 28, from: "sides" })
  }, [iWon, burst])

  const myRounds = roundHistory.filter((r) => r.activePlayerId === selfId)
  const right = myRounds.filter((r) => r.result?.kind === "main_correct").length
  const stolen = roundHistory.filter((r) => r.result?.kind === "steal_correct" && r.result?.winnerPlayerId === selfId).length

  const title =
    winners.length === 0
      ? "No points this time"
      : winners.length > 1
        ? `A tie: ${winners.map((p) => p.displayName).join(" and ")}`
        : iWon
          ? "You won!"
          : `${winners[0]!.displayName} won!`

  return (
    <main className="live-finished">
      <section className="live-finished-say">
        <StateTitle className="title-xl">{title}</StateTitle>
        <p className="body">
          {roundHistory.length} {roundHistory.length === 1 ? "round" : "rounds"} played.
          {me && !iWon && best > 0 ? ` You came ${ordinal(placeOf(me.score, players))}.` : ""}
          {me && myRounds.length ? ` You had ${times(myRounds.length, "turn")}, got ${right} right and stole ${stolen}.` : ""}
        </p>
        <div className="live-finished-actions">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => {
              liveRoomActions.clearAfterGame()
              window.location.reload()
            }}
          >
            Play again
          </button>
          <a href={backUrl} className="btn btn-quiet btn-lg">
            Home
          </a>
        </div>
      </section>
      <div className="live-finished-board">
        <Podium players={players.map((p) => ({ id: p.id, name: p.displayName, score: p.score }))} />
        <Standings final selfId={selfId} players={players.map((p) => ({ id: p.id, name: p.displayName, score: p.score }))} />
      </div>
    </main>
  )
}

/** The best three on their blocks. The list under it has everybody, so this is only for show. */
function Podium({ players }: { players: Standing[] }) {
  const top = players.filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 3)
  if (!top.length) return null
  return (
    <div className="podium" aria-hidden="true">
      {[top[1], top[0], top[2]].map((p, i) =>
        p ? (
          <div key={p.id} className="podium-block" data-place={placeOf(p.score, players)} data-slot={["left", "middle", "right"][i]}>
            <Buddy player={p} mood={placeOf(p.score, players) === 1 ? "winner" : "happy"} className="podium-buddy" />
            <span>{placeOf(p.score, players)}</span>
          </div>
        ) : null
      )}
    </div>
  )
}

const times = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`
