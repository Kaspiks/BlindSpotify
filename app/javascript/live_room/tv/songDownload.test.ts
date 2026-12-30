import { afterEach, describe, expect, it, vi } from "vitest"
import { STEP_SECONDS, SongDownload } from "./songDownload"

const SECOND = 16_000

/** A server with files of this many seconds. Every byte says which second it belongs to. */
function serve(seconds: number, { ranges = true, fails = 0 } = {}) {
  const file = Uint8Array.from({ length: seconds * SECOND }, (_, i) => Math.floor(i / SECOND))
  const asked: string[] = []
  let atOnce = 0
  const stats = { most: 0, asked }
  vi.stubGlobal("fetch", async (url: string, init: { headers: Record<string, string> }) => {
    asked.push(`${url} ${init.headers.Range ?? "all"}`)
    stats.most = Math.max(stats.most, ++atOnce)
    await Promise.resolve()
    atOnce -= 1
    if (fails-- > 0) return new Response(null, { status: 503 })
    const range = /bytes=(\d+)-(\d*)/.exec(init.headers.Range ?? "")
    if (!ranges || !range) return new Response(file)
    const piece = file.slice(Number(range[1]), range[2] ? Number(range[2]) + 1 : undefined)
    return new Response(piece, { status: 206, headers: { "Content-Range": `bytes ${range[1]}-${Number(range[1]) + piece.length - 1}/${file.length}` } })
  })
  return stats
}

const names = (n: number) => Array.from({ length: n }, (_, i) => `/part-${i}`)

describe("the download of a song", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("has the first seconds of every part before it goes on, and ends with the whole song", async () => {
    const { asked } = serve(120)
    const song = new SongDownload("a", names(10), true)
    await song.upTo(0)
    expect(asked).toHaveLength(10)
    expect(asked[0]).toBe(`/part-0 bytes=0-${STEP_SECONDS[0]! * SECOND - 1}`)
    expect(song.start(9).byteLength).toBe(STEP_SECONDS[0]! * SECOND)
    expect(song.complete).toBe(false)

    await song.upTo(STEP_SECONDS.length - 1)
    expect(song.complete).toBe(true)
    const whole = new Uint8Array(song.start(3))
    expect(whole).toHaveLength(120 * SECOND)
    expect([0, 14, 15, 39, 40, 99, 100, 119].map((s) => whole[s * SECOND])).toEqual([0, 14, 15, 39, 40, 99, 100, 119])
  })

  it("asks for nothing more once a short song is there", async () => {
    const { asked } = serve(12)
    const song = new SongDownload("a", names(2), true)
    await song.upTo(2)
    expect(asked).toHaveLength(2)
    expect(song.complete).toBe(true)
  })

  it("takes the whole file where the server knows no pieces", async () => {
    serve(120, { ranges: false })
    const song = new SongDownload("a", names(2), true)
    await song.upTo(0)
    expect(song.complete).toBe(true)
  })

  it("leaves room on the server for others", async () => {
    const stats = serve(20)
    await new SongDownload("a", names(10), true).upTo(0)
    expect(stats.most).toBeLessThanOrEqual(4)
  })

  it("tries again after a short trouble, but not for ever", async () => {
    vi.useFakeTimers()
    serve(20, { fails: 2 })
    const song = new SongDownload("a", names(1), true)
    const arrived = song.upTo(0)
    await vi.runAllTimersAsync()
    await arrived
    expect(song.reached).toBe(0)

    serve(20, { fails: 99 })
    const broken = expect(new SongDownload("b", names(1), true).upTo(0)).rejects.toThrow("HTTP 503")
    await vi.runAllTimersAsync()
    await broken
    vi.useRealTimers()
  })
})
