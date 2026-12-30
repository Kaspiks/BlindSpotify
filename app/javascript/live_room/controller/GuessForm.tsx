import { useState } from "react"
import { useTapOnce } from "./useTapOnce"

/** Song or artist, and the year for a bonus. The button sits right under the fields, so an open keyboard never hides it. */
export function GuessForm({ button, onSubmit }: { button: string; onSubmit: (text: string, year?: string) => void }) {
  const [text, setText] = useState("")
  const [year, setYear] = useState("")
  const [sent, once] = useTapOnce()

  return (
    <form
      className="guess-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) once(() => onSubmit(text.trim(), year || undefined))
      }}
    >
      <label className="field">
        <span className="field-label">Title or artist</span>
        <input
          className="field-input"
          value={text}
          maxLength={200}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <label className="field">
        <span className="field-label">Year, bonus</span>
        <input
          className="field-input tabular-nums"
          value={year}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="send"
          onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
        />
      </label>
      <button type="submit" className="btn btn-primary btn-lg btn-block guess-form-send" disabled={sent || !text.trim()} aria-busy={sent}>
        {sent ? "Sending" : button}
      </button>
    </form>
  )
}
