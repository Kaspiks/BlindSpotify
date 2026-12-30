import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react"
import { Icon } from "../../../ui/Icon"
import { clock } from "./TimeSlats"

/** The bottom rail of the blind: play, pause and seek. It says nothing about the song. */
export function AudioRail({ url, onPlaying }: { url: string; onPlaying: (playing: boolean) => void }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    const el = audioRef.current
    if (!el) return

    setTime(0)
    el.removeAttribute("crossorigin")
    el.src = url
    el.load()
    void el.play().catch((e: Error) => {
      if (e.name === "NotAllowedError") setBlocked(true)
    })

    const onPlay = () => {
      setBlocked(false)
      setPlaying(true)
    }
    const onPause = () => setPlaying(false)
    const onEnded = () => {
      setPlaying(false)
      setTime(0)
    }
    const onTime = () => setTime(el.currentTime)
    const onMeta = () => {
      if (el.duration && isFinite(el.duration)) setDuration(el.duration)
    }

    el.addEventListener("play", onPlay)
    el.addEventListener("pause", onPause)
    el.addEventListener("ended", onEnded)
    el.addEventListener("timeupdate", onTime)
    el.addEventListener("loadedmetadata", onMeta)
    el.addEventListener("canplay", onMeta)

    return () => {
      el.pause()
      el.removeAttribute("src")
      el.removeEventListener("play", onPlay)
      el.removeEventListener("pause", onPause)
      el.removeEventListener("ended", onEnded)
      el.removeEventListener("timeupdate", onTime)
      el.removeEventListener("loadedmetadata", onMeta)
      el.removeEventListener("canplay", onMeta)
    }
  }, [url])

  useEffect(() => onPlaying(playing), [playing, onPlaying])

  const toggle = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    if (el.paused) void el.play().catch(() => {})
    else el.pause()
  }, [])

  const at = (s: number) => clock(Math.floor(s))

  return (
    <div className="night audio-rail" data-playing={playing || undefined} data-blocked={blocked || undefined}>
      <audio ref={audioRef} preload="auto" />
      <button type="button" data-press="" className="audio-rail-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
        <Icon name={playing ? "player-pause" : "player-play"} className="h-7 w-7" />
      </button>
      {blocked ? (
        <p className="flex-1 font-bold">Tap play to hear the song</p>
      ) : (
        <>
          <input
            type="range"
            className="audio-rail-seek"
            aria-label="Position in the song"
            aria-valuetext={`${at(time)} of ${at(duration)}`}
            min={0}
            max={duration || 1}
            step={1}
            value={duration ? Math.min(time, duration) : 0}
            style={{ "--at": duration ? time / duration : 0 } as CSSProperties}
            onChange={(e) => {
              const el = audioRef.current
              if (el && duration) el.currentTime = Number(e.target.value)
            }}
          />
          <p className="small shrink-0 tabular-nums">
            {at(time)} / {at(duration)}
          </p>
        </>
      )}
    </div>
  )
}
