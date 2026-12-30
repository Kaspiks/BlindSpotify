import type { jammerImage } from "../../stage3d"
import { type JammerMood, jammerSeed } from "../../controllers/fx/jammer.js"

type Stage3d = { jammerImage: typeof jammerImage }

const ready = new Map<string, string>()
let code: Promise<Stage3d> | undefined
let failed = false

const keyOf = (seed: string | number, mood: JammerMood, size: number) => `${jammerSeed(seed)}|${mood}|${size}`

/** The 3D picture if it has been made before, without waiting. */
export const madePicture = (seed: string | number, mood: JammerMood, size: number) => ready.get(keyOf(seed, mood, size))

/** One of three sizes, so that the same picture serves places of about the same size. */
export function pictureSize(width: number): number {
  const pixels = width * Math.min(window.devicePixelRatio || 1, 2.5)
  return pixels <= 160 ? 160 : pixels <= 320 ? 320 : 640
}

/** A picture of the 3D character, or undefined when this page or this device has none: then the drawing stays. */
export async function jammerPicture(seed: string | number, mood: JammerMood, size: number): Promise<string | undefined> {
  if (failed || !canDraw()) return undefined
  try {
    code ??= import(document.querySelector<HTMLMetaElement>('meta[name="stage3d"]')!.content) as Promise<Stage3d>
    const url = await (await code).jammerImage(seed, mood, size)
    ready.set(keyOf(seed, mood, size), url)
    return url
  } catch {
    failed = true
    return undefined
  }
}

let able: boolean | undefined
function canDraw() {
  if (able !== undefined) return able
  const { deviceMemory = 4, connection } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  if (!document.querySelector('meta[name="stage3d"]') || deviceMemory < 3 || connection?.saveData) return (able = false)
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true })
  gl?.getExtension("WEBGL_lose_context")?.loseContext()
  return (able = !!gl)
}
