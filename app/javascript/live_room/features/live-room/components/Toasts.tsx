import { useEffect } from "react"
import { useUiStore, type ToastItem } from "../../../stores/uiStore"
import { Icon } from "../../../ui/Icon"

/** Game rules answer with short codes; these are the ones a player can run into. */
const WORDS: Record<string, string> = {
  need_players: "Somebody has to join first.",
  not_active_player: "It is not your turn.",
  active_player_cannot_steal: "You had your guess. The others can steal now.",
  steal_held_by_other: "Somebody was faster.",
  not_steal_holder: "Somebody else has the steal.",
  duplicate_main_guess: "You already guessed this round.",
  duplicate_card_scan: "That card is already in play.",
  only_active_player_or_host_scans: "Only the player whose turn it is, or the host, can scan a card.",
  player_already_in_room: "That player is already here.",
  no_active_round: "This round is over.",
  no_card: "There is no song on the table yet.",
  "Unrecognized QR": "That is not a BlindJam card. Paste the whole link from its QR code.",
  "Could not sync room state": "Could not load the room. Check your connection and reload."
}

const say = (message: string) => WORDS[message] ?? (/^[a-z_]+(:[a-z_]+)?$/.test(message) ? "That does not work right now." : message)

export function Toasts() {
  const toasts = useUiStore((s) => s.toasts)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.slice(-3).map((t) => (
        <Toast key={t.id} toast={t} />
      ))}
    </div>
  )
}

function Toast({ toast }: { toast: ToastItem }) {
  const dismiss = useUiStore((s) => s.dismissToast)
  useEffect(() => {
    const id = window.setTimeout(() => dismiss(toast.id), 7_000)
    return () => window.clearTimeout(id)
  }, [toast.id, dismiss])

  return (
    <div className="toast fx-enter" data-tone={toast.tone} role={toast.tone === "error" ? "alert" : undefined}>
      {toast.tone === "error" ? <Icon name="alert-circle" /> : null}
      <span className="min-w-0 flex-1 break-words">{say(toast.message)}</span>
      <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => dismiss(toast.id)}>
        <Icon name="x" />
      </button>
    </div>
  )
}
