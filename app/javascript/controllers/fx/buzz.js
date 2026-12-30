// Short phone vibrations for moments that matter when nobody is looking at the phone.
// Does nothing where vibration is missing or the page is in the background.
export const BUZZES = {
  tap: 10,
  card: [14, 40, 14],
  turn: [60, 60, 120],
  steal: [40, 40, 40, 40, 40],
  correct: [30, 50, 90],
  wrong: 160
}

/** @param {keyof typeof BUZZES} kind */
export function buzz(kind) {
  const pattern = BUZZES[kind]
  if (!pattern || typeof navigator.vibrate !== "function" || document.hidden) return
  // Browsers refuse, and log, a vibration before the first touch.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  navigator.vibrate(pattern)
}
