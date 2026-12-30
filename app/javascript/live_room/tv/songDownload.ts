/** Bytes a second of the parts, which are 128 kbit/s MP3s. */
const BYTES_PER_SECOND = 16_000
/** A long song arrives in steps, so it can start after the first one. Each is long enough to play while the next arrives. */
export const STEP_SECONDS = [15, 40, 100, Infinity]
/** More at once would not be faster, and would keep the server from answering anybody else. */
const AT_ONCE = 4
const TRIES = 4

type File = { url: string; bytes: Uint8Array<ArrayBuffer>; complete: boolean }

/** The files of one song, downloaded side by side so that all of them reach equally far. */
export class SongDownload {
  private readonly stopper = new AbortController()
  private readonly files: File[]
  private readonly steps: Promise<void>[] = []
  /** The last step that has arrived. */
  reached = -1

  constructor(readonly key: string, urls: string[], private readonly inSteps: boolean) {
    this.files = urls.map((url) => ({ url, bytes: new Uint8Array(0), complete: false }))
  }

  get complete(): boolean {
    return this.files.every((f) => f.complete)
  }

  upTo(step: number): Promise<void> {
    this.steps[step] ??= this.fetchStep(step)
    return this.steps[step]!
  }

  /** A copy of one file from its start, because decoding empties what it is given. */
  start(file: number, step = this.reached): ArrayBuffer {
    const { bytes } = this.files[file]!
    return bytes.slice(0, this.inSteps ? STEP_SECONDS[step]! * BYTES_PER_SECOND : undefined).buffer
  }

  cancel(): void {
    this.stopper.abort()
  }

  private async fetchStep(step: number): Promise<void> {
    if (step > 0) await this.upTo(step - 1)
    const waiting = this.files.filter((f) => !f.complete)
    const work = async () => {
      for (let file = waiting.shift(); file; file = waiting.shift()) await this.fetchMore(file, step)
    }
    await Promise.all(Array.from({ length: AT_ONCE }, work))
    this.reached = step
  }

  private async fetchMore(file: File, step: number): Promise<void> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.fetchPiece(file, step)
      } catch (error) {
        if (attempt >= TRIES || this.stopper.signal.aborted) throw error
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt))
      }
    }
  }

  private async fetchPiece(file: File, step: number): Promise<void> {
    const from = file.bytes.length
    const to = STEP_SECONDS[step]! * BYTES_PER_SECOND
    const headers: HeadersInit = this.inSteps ? { Range: `bytes=${from}-${Number.isFinite(to) ? to - 1 : ""}` } : {}
    const res = await fetch(file.url, { credentials: "same-origin", headers, signal: this.stopper.signal })
    if (!res.ok) throw new Error(`song download failed: HTTP ${res.status}`)
    const piece = new Uint8Array(await res.arrayBuffer())
    // A server that sends everything at once answers 200 instead of 206.
    if (res.status !== 206) {
      file.bytes = piece
      file.complete = true
      return
    }
    const joined = new Uint8Array(from + piece.length)
    joined.set(file.bytes)
    joined.set(piece, from)
    file.bytes = joined
    file.complete = joined.length >= Number(res.headers.get("Content-Range")?.split("/")[1])
  }
}
