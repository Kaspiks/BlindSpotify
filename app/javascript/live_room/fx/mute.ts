/**
 * One switch for everything the TV plays: the song and the game's own sounds. It is kept for this tab only, so a party
 * never starts silent because somebody pressed mute last week.
 */
const KEY = "blindjam_muted"
const watchers = new Set<(on: boolean) => void>()
let on = read()

function read(): boolean {
  try {
    return sessionStorage.getItem(KEY) !== "yes"
  } catch {
    return true
  }
}

export const soundOn = (): boolean => on

export function toggleSound(): void {
  on = !on
  try {
    if (on) sessionStorage.removeItem(KEY)
    else sessionStorage.setItem(KEY, "yes")
  } catch {
    // Private windows may refuse; the switch still works until the page closes.
  }
  watchers.forEach((notify) => notify(on))
}

export function onSound(notify: (on: boolean) => void): () => void {
  watchers.add(notify)
  return () => watchers.delete(notify)
}
