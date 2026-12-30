/**
 * Guess-matching utilities: normalisation, artist aliases, and fuzzy matching via fast-fuzzy.
 */
import { fuzzy } from "fast-fuzzy"

export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['']/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export const artistAliases: Record<string, string[]> = {
  "pink": ["p!nk"],
  "the weeknd": ["weeknd"],
  "acdc": ["ac/dc", "ac dc"],
  "guns n roses": ["guns and roses", "gnr"],
  "the beatles": ["beatles"],
  "the rolling stones": ["rolling stones"],
  "led zeppelin": ["led zep"],
  "red hot chili peppers": ["rhcp", "red hot chilli peppers"],
  "outkast": ["out kast"],
  "n sync": ["nsync", "*nsync"],
  "ke ha": ["kesha", "ke$ha"],
  "sia": ["sia furler"],
}

const FUZZY_THRESHOLD = 0.75

export function isCloseMatch(input: string, correct: string): boolean {
  if (!input || !correct) return false
  return fuzzy(input, correct) >= FUZZY_THRESHOLD
}

export function checkGuess(input: string, correct: string): boolean {
  const normInput = normalize(input)
  const normCorrect = normalize(correct)
  if (!normInput || !normCorrect) return false

  if (normInput === normCorrect) return true

  const aliases = artistAliases[normCorrect]
  if (aliases?.some((a) => normalize(a) === normInput)) return true

  if (isCloseMatch(normInput, normCorrect)) return true

  if (normInput.includes(normCorrect) || normCorrect.includes(normInput)) return true

  return false
}

/** Same as `normalize`, but keeps every alphabet, and drops "(Remastered 2011)" and "- Radio Edit". */
function plainTitle(s: string): string {
  const main = s.replace(/[([].*?[)\]]/g, " ").replace(/\s[-–]\s.*$/, " ")
  return (main.trim() || s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

/** Classic also accepts phrases containing the title and excerpts of longer titles. */
export function isTitle(input: string, title: string, allowPartial = false): boolean {
  const guess = plainTitle(input)
  const right = plainTitle(title)
  if (!guess || !right) return false
  if (guess === right) return true
  const [short, long] = guess.length < right.length ? [guess, right] : [right, guess]
  // Compare whole words. A percentage alone accepts two edits in ten
  // letters, which makes "invincible" score for "invisible".
  if (!guess.includes(" ") && !right.includes(" ")) {
    return long.length >= 5 && fuzzy(guess, right, { useSellers: false }) >= 1 - 1 / long.length
  }
  if (allowPartial) return checkGuess(guess, right)
  if (` ${long} `.includes(` ${short} `)) return short.length / long.length >= 0.5
  return fuzzy(guess, right) >= 0.8 && short.length / long.length >= 0.7
}
