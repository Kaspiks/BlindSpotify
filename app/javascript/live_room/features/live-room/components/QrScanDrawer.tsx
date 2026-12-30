import { m, useDragControls, useMotionValue } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { liveRoomActions } from "../../../stores/liveRoomActions"
import { useUiStore } from "../../../stores/uiStore"
import { getSessionPlayerId } from "../../../stores/sessionContext"
import { Icon } from "../../../ui/Icon"

type Props = {
  origin: string
}

/** Puts a printed card on the table by the link in its QR code. */
export function QrScanDrawer({ origin }: Props) {
  const open = useUiStore((s) => s.qrDrawerOpen)
  const close = useUiStore((s) => s.closeQrDrawer)
  const [raw, setRaw] = useState("")
  const dialog = useRef<HTMLDialogElement>(null)

  const controls = useDragControls()
  const y = useMotionValue(0)

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    y.jump(0)
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open, y])

  const selfId = getSessionPlayerId()

  return (
    <m.dialog
      ref={dialog}
      className="dialog day sheet-dialog"
      aria-labelledby="card-dialog-title"
      onClose={close}
      style={{ y }}
      drag="y"
      dragListener={false}
      dragControls={controls}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.04, bottom: 0.95 }}
      onDragEnd={(_, { offset, velocity }) => {
        if (offset.y > 90 || (velocity.y > 450 && offset.y > 12)) close()
      }}
    >
      <span className="sheet-grip" aria-hidden="true" onPointerDown={(e) => controls.start(e)} />
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!raw.trim()) return
          if (selfId) void liveRoomActions.handleQrScan(raw.trim(), selfId, origin)
          setRaw("")
          close()
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="card-dialog-title" className="title-md">
            Put a card on the table
          </h2>
          <button type="button" className="btn btn-quiet btn-icon" onClick={close} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <label className="field">
          <span className="field-label">Link from the card</span>
          <textarea className="field-input" value={raw} autoCapitalize="none" spellCheck={false} onChange={(e) => setRaw(e.target.value)} />
          <span className="field-hint">Scan the QR code with your camera app, copy the link and paste it here. The code after /q/ works too.</span>
        </label>
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!raw.trim() || !selfId}>
          Play this card
        </button>
      </form>
    </m.dialog>
  )
}
