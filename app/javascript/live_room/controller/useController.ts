import { useCallback, useEffect, useRef, useState } from "react"
import { createActionCableRoomTransport } from "../lib/realtime/actionCableRoomTransport"
import type { RoomTransport } from "../lib/realtime/transport"
import { isNewerState, type TvIntent, type TvPublicState } from "../tv/protocol"

/** Also tells the TV this phone is here; it counts a phone as away after 25 s. */
const HELLO_MS = 10_000
/** The TV repeats its state every 5 s. */
const TV_TIMEOUT_MS = 12_000
/** A TV that is there answers a phone's first hello at once. */
const FIRST_ANSWER_MS = 4_000

export type ReceivedState = TvPublicState & {
  /** The TV's countdown in this phone's clock. */
  deadline: number | null
}

/** A phone's side of TV mode: shows what the TV says and sends what the player taps. It holds no game logic. */
export function useController(cfg: { code: string; token: string; cableUrl: string }) {
  const [state, setState] = useState<ReceivedState | null>(null)
  /** null until the TV has answered, or had time to. */
  const [tvOnline, setTvOnline] = useState<boolean | null>(null)
  const transport = useRef<RoomTransport | null>(null)
  const lastHeard = useRef(0)

  const send = useCallback((intent: TvIntent) => {
    transport.current?.sendRoomEvent({ type: "tv_intent", payload: intent })
  }, [])

  useEffect(() => {
    lastHeard.current = Date.now() + FIRST_ANSWER_MS - TV_TIMEOUT_MS
    const hello = () => send({ kind: "hello" })
    const t = createActionCableRoomTransport(cfg.cableUrl, { token: cfg.token, onConnected: hello })
    transport.current = t
    const unsubscribe = t.subscribe(cfg.code, (raw) => {
      const msg = raw as { type?: string; payload?: TvPublicState }
      if (msg.type !== "tv_state" || !msg.payload) return
      const next = msg.payload
      const now = Date.now()
      lastHeard.current = now
      setTvOnline(true)
      const left = next.round?.remainingMs
      setState((prev) => (isNewerState(prev, next) ? { ...next, deadline: left == null ? null : now + left } : prev))
    })

    const helloTimer = window.setInterval(hello, HELLO_MS)
    const watchTimer = window.setInterval(() => {
      if (Date.now() - lastHeard.current > TV_TIMEOUT_MS) setTvOnline(false)
    }, 1_000)
    const onVisible = () => {
      if (document.visibilityState === "visible") hello()
    }
    document.addEventListener("visibilitychange", onVisible)

    return () => {
      window.clearInterval(helloTimer)
      window.clearInterval(watchTimer)
      document.removeEventListener("visibilitychange", onVisible)
      unsubscribe()
      t.disconnect()
      transport.current = null
    }
  }, [cfg.code, cfg.token, cfg.cableUrl, send])

  return { state, tvOnline, send }
}
