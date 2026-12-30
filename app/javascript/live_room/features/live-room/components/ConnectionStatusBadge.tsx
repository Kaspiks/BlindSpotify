import { useRef } from "react"
import { useLiveRoomShallow } from "../../../hooks/useLiveRoom"
import { useSyncStore } from "../../../stores/syncStore"

/** Says nothing while all is well; a problem gets words, not only a colour. */
export function ConnectionStatusBadge() {
  const { connected, mode } = useLiveRoomShallow()
  const reconcileStatus = useSyncStore((s) => s.reconcileStatus)
  const wasConnected = useRef(false)
  if (connected) wasConnected.current = true

  if (mode === "offline") return <span className="tag">On this device</span>
  const problem = !connected
    ? wasConnected.current
      ? "Reconnecting"
      : "Connecting"
    : reconcileStatus === "error"
      ? "Out of step, reload"
      : null
  return (
    <span role="status" data-connected={connected || undefined}>
      {problem ? <span className={`tag ${reconcileStatus === "error" ? "tag-bad" : "tag-busy"}`}>{problem}</span> : <span className="sr-only">Connected</span>}
    </span>
  )
}
