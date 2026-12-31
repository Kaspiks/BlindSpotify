import { AbsoluteFill, Audio, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion"
import { Video } from "@remotion/media"
import type { CSSProperties, ReactNode } from "react"
import { body, colour, display, Label, shot, useCamera, useStep, useTall, type Shot } from "./look"
import { Captions, Glide, linesOf, Phone, ShutBlind, Slam, Tv, useVisit } from "./parts"
import plan from "./import-plan.json"

export const IMPORT_SECONDS = plan.seconds
const { scenes } = plan
const lines = linesOf(plan)
const order = Object.keys(scenes) as (keyof typeof scenes)[]
const shown = { link: CopyLink, import: Import, play: Play, cards: Cards, table: Table }
const snap = Easing.bezier(0.2, 1.4, 0.4, 1), smooth = Easing.bezier(0.65, 0, 0.35, 1)

export function ImportPlaylist({ sound, cover }: { sound?: string; cover?: boolean }) {
  const { fps } = useVideoConfig()
  return (
    <AbsoluteFill style={{ background: colour.ink }}>
      {/* The two scenes on the green table touch: no dark gap slides through between them. */}
      <Sequence from={Math.round((scenes.table.at - 0.2) * fps)} durationInFrames={Math.round((plan.glide + 0.4) * fps)} layout="none"><AbsoluteFill style={{ background: "#1e624a" }} /></Sequence>
      {order.map((name, i) => {
        const Scene = shown[name], frames = Math.round((scenes[name].to - scenes[name].at) * fps)
        return (
          <Sequence key={name} name={name} from={Math.round(scenes[name].at * fps)} durationInFrames={frames} premountFor={fps}>
            <Glide first={i === 0} last={i === order.length - 1} frames={frames} seconds={plan.glide}><Scene /></Glide>
          </Sequence>
        )
      })}
      <ShutBlind at={plan.shut} address={plan.address} />
      {!cover && <Captions lines={lines} />}
      {sound && <Audio src={staticFile(sound)} />}
    </AbsoluteFill>
  )
}

/** Second of the film as a frame of the scene. */
const useAt = (scene: keyof typeof scenes) => { const { fps } = useVideoConfig(); return (second: number) => (second - scenes[scene].at) * fps }

const SONGS = [["Neon Pyjamas", "The Lost Remotes"], ["Kitchen Floor Disco", "Marlow & Finch"], ["Three Missed Calls", "Juno Parade"], ["Biscuit Weather", "Tin Umbrella"], ["Say It Louder", "Coral Avenue"], ["Elevator Romance", "The Lost Remotes"]]

/** A finger's touch: a disc that lands and lifts. */
function Touch({ x, y, at }: { x: number; y: number; at: number }) {
  const come = useStep(at - 18, 14), gone = useStep(at + 8, 12)
  return <div style={{ position: "absolute", left: x - 34, top: y - 34, width: 68, height: 68, borderRadius: 34, background: colour.daylight, border: `5px solid ${colour.ink}`, opacity: 0.9 * come * (1 - gone), transform: `translateY(${(1 - come) * 90}px) scale(${1 - 0.25 * useStep(at - 3, 4) + 0.25 * useStep(at + 4, 6)})` }} />
}

/** A music app with a playlist in it. It is drawn and looks like no real one; only its words are Deezer's. */
function CopyLink() {
  const at = useAt("link"), tall = useTall(), frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const zoom = tall ? 1.46 : 1.12
  const share = at(4.5), copy = at(5.4)
  const sheet = useStep(share + 6, 22) - useStep(copy + 14, 18)
  const chip = useStep(copy + 6, 20, snap)
  const rise = useStep(at(0) - 30, 40)
  const camera = useCamera(tall ? [{ at: 0, x: 0, y: 0, zoom: 1 }, { at: at(3), x: 0, y: -40, zoom: 1.08, frames: 80 }] : [{ at: 0, x: 0, y: 0, zoom: 1 }, { at: at(2.9), x: 0, y: 30, zoom: 1.12, frames: 90 }])
  return (
    <AbsoluteFill style={{ transform: `scale(${camera.zoom}) translate(${-camera.x}px,${-camera.y}px)` }}>
      <div style={{ position: "absolute", left: width / 2 - 260, top: (tall ? 660 : height / 2 - 10) - 440, width: 520, height: 880, transform: `translateY(${(1 - rise) * 60}px) scale(${zoom})`, borderRadius: 58, background: colour.ink, padding: 16, boxSizing: "border-box", boxShadow: `0 0 0 5px ${colour.line}, 22px 22px 0 ${colour.ink}` }}>
        <div style={{ position: "relative", width: 488, height: 848, borderRadius: 44, overflow: "hidden", background: "#f4f6f2", color: colour.ink, ...body }}>
          <div style={{ height: 268, background: colour.vocals, padding: "34px 30px", boxSizing: "border-box", display: "flex", gap: 24, alignItems: "flex-end" }}>
            <div style={{ width: 164, height: 164, flex: "none", overflow: "hidden", border: `6px solid ${colour.ink}`, transform: "rotate(-3deg)" }}>
              {[colour.drums, colour.bass, colour.guitar, colour.melody].map((c) => <div key={c} style={{ height: 41, background: c }} />)}
            </div>
            <div><div style={{ fontSize: 22 }}>Playlist</div><div style={{ ...display, fontSize: 40, marginTop: 8 }}>Kitchen party</div><div style={{ fontSize: 22, marginTop: 12 }}>24 songs, public</div></div>
          </div>
          <div style={{ display: "flex", gap: 16, padding: "22px 30px 14px" }}>
            <div style={{ fontSize: 26, padding: "14px 30px", background: colour.ink, color: "#f4f6f2", borderRadius: 40 }}>Play</div>
            <div style={{ fontSize: 26, padding: "11px 30px", border: `3px solid ${colour.ink}`, borderRadius: 40, background: frame >= share - 3 && frame < share + 10 ? colour.bass : "transparent" }}>Share</div>
          </div>
          {SONGS.map(([title, artist], i) => (
            <div key={title} style={{ display: "flex", gap: 18, alignItems: "center", padding: "9px 30px" }}>
              <div style={{ width: 54, height: 54, background: [colour.melody, colour.drums, colour.guitar, colour.bass, colour.vocals, colour.melody][i] }} />
              <div><div style={{ fontSize: 25 }}>{title}</div><div style={{ fontSize: 20, opacity: 0.7 }}>{artist}</div></div>
            </div>
          ))}
          <div style={{ position: "absolute", inset: 0, background: colour.ink, opacity: 0.5 * sheet }} />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, background: "#fff", borderRadius: "34px 34px 0 0", padding: "30px 30px 46px", transform: `translateY(${(1 - sheet) * 104}%)` }}>
            <div style={{ fontSize: 30, marginBottom: 20 }}>Share this playlist</div>
            <div style={{ fontSize: 30, padding: "22px 26px", background: frame >= copy - 3 ? colour.bass : "#e6ebe6", borderRadius: 18 }}>Copy link</div>
            <div style={{ fontSize: 30, padding: "22px 26px", marginTop: 14, background: "#e6ebe6", borderRadius: 18, opacity: 0.6 }}>Send to a friend</div>
          </div>
          <Touch x={244} y={330} at={share} />
          <Touch x={190} y={646} at={copy} />
        </div>
      </div>
      {frame > copy && <Label size={tall ? 44 : 40} ground={colour.bass} style={{ left: "50%", top: tall ? 1130 : 760, transform: `translate(-50%,0) rotate(-2deg) scale(${chip})` }}>deezer.com/playlist/…</Label>}
      <Slam at={0.35} until={2.1} size={tall ? 92 : 124} ground={colour.drums} style={{ left: "50%", top: tall ? 660 : "50%" }}>{tall ? "Your songs!" : "Bring your songs!"}</Slam>
    </AbsoluteFill>
  )
}

/** A laptop's page, 1280 x 800, or a phone's, 390 x 844; the camera is told points of that page. */
function Screen({ file, from = 0, camera, width: w, height: h, children }: { file: string; from?: number; camera: Shot; width: number; height: number; children?: ReactNode }) {
  const { width, height, fps } = useVideoConfig()
  return (
    <div style={{ position: "absolute", transformOrigin: "0 0", transform: `translate(${width / 2}px,${height / 2}px) scale(${camera.zoom}) translate(${-camera.x}px,${-camera.y}px)` }}>
      <Video src={staticFile(file)} trimBefore={Math.round(from * fps)} muted style={{ width: w, height: h, boxShadow: `0 0 0 ${w > 600 ? 14 : 5}px ${colour.ink}, 0 0 0 ${w > 600 ? 18 : 7}px ${colour.line}` }} />
      {children}
    </div>
  )
}

/** One take, from the list of playlists to the saved years. */
function Import() {
  const tall = useTall(), at = useAt("import")
  // On a tall picture the phone's own page fills the width; the bottom of the picture is for the words.
  const y = (top: number, zoom: number) => top + 960 / zoom - 60 / zoom
  const camera = useCamera(tall ? [
    { at: 0, x: 195, y: y(0, 2.05), zoom: 2.05 }
  ] : [
    { at: 0, x: 640, y: 400, zoom: 1.35 },
    { at: at(12.2), x: 860, y: 300, zoom: 1.75, frames: 90 },
    { at: at(17), x: 640, y: 400, zoom: 1.35, frames: 50 },
    { at: at(19.4), x: 640, y: 470, zoom: 1.55, frames: 240 },
    { at: at(26), x: 640, y: 400, zoom: 1.35, frames: 40 },
    { at: at(31.4), x: 660, y: 390, zoom: 1.5, frames: 80 },
    { at: at(34.2), x: 650, y: 340, zoom: 1.5, frames: 60 },
    { at: at(38.4), x: 560, y: 380, zoom: 1.7, frames: 55 },
    { at: at(43.3), x: 680, y: 400, zoom: 1.4, frames: 50 }
  ])
  return (
    <>
      {tall ? <Screen file="import-phone.mp4" camera={camera} width={390} height={844} /> : <Screen file="import-laptop.mp4" camera={camera} width={1280} height={800} />}
      <Slam at={16.75} until={18.6} size={tall ? 130 : 150} ground={colour.guitar} style={{ left: tall ? "50%" : "68%", top: tall ? 560 : "44%" }}>24 songs!</Slam>
      <Robot from={at(41.0)} to={at(42.4)} />
    </>
  )
}

/** The list goes away to an AI and comes back filled in. */
function Robot({ from, to }: { from: number; to: number }) {
  const tall = useTall(), frame = useCurrentFrame()
  const come = useStep(from, 16, snap), go = useStep(to - 12, 12, Easing.in(Easing.cubic))
  if (frame < from || frame > to) return null
  return (
    <div style={{ position: "absolute", left: "50%", top: tall ? 620 : "46%", width: tall ? 760 : 700, transform: `translate(-50%,-50%) translateX(${(1 - come) * 700 - go * 1500}px) rotate(${2 - come * 3}deg)`, background: colour.daylight, border: `10px solid ${colour.ink}`, boxShadow: `14px 14px 0 ${colour.ink}`, color: colour.ink }}>
      <div style={{ ...display, fontSize: 44, background: colour.melody, padding: "18px 28px", borderBottom: `8px solid ${colour.ink}` }}>Any AI</div>
      {[["Three Missed Calls", "2014"], ["Pool Noodle", "2022"], ["Balcony", "2018"]].map(([song, year], i) => (
        <div key={song} style={{ ...body, display: "flex", justifyContent: "space-between", fontSize: 44, padding: "16px 28px" }}><span>{song}</span><Pop at={from + 22 + i * 10}>{year}</Pop></div>
      ))}
    </div>
  )
}
function Pop({ at, children }: { at: number; children: ReactNode }) {
  const here = useStep(at, 12, snap)
  return <span style={{ background: colour.bass, padding: "0 14px", transform: `scale(${here})` }}>{children}</span>
}

/** The TV with everybody's phone, and then one phone alone. */
function Play() {
  const tall = useTall(), at = useAt("play"), { fps } = useVideoConfig()
  const alone = at(50.35)
  const camera = useCamera(tall ? [shot(0, 960, 540, 0.62, 430), shot(at(48), 960, 540, 0.5625, 380, 50)] : [{ at: 0, x: 960, y: 540, zoom: 1.12 }, { at: at(47.9), x: 1290, y: 560, zoom: 0.72, frames: 55 }])
  const leo = useVisit(at(48.3) / fps, 99), solo = useStep(alone, 36, Easing.bezier(0.2, 1.15, 0.4, 1)), tv = useStep(alone, 32, smooth)
  const x = tall ? 540 : 1640, y = tall ? 1010 : 500, mid = tall ? { x: 540, y: 760, size: 1.5 } : { x: 960, y: 520, size: 1.06 }
  return (
    <>
      <div style={{ position: "absolute", inset: 0, transform: `translateY(${-tv * 1300}px)` }}><Tv file="idea-tv.mp4" from={1.5} camera={camera} /></div>
      <Phone file="first-game-leo.mp4" from={4.5} name="Leo" ground={colour.bass} x={x} y={y + leo + tv * 1700} size={tall ? 0.78 : 1.05} />
      {solo > 0 && <Sequence from={Math.round(alone)} layout="none"><Phone file="alone-phone.mp4" name="Just me" ground={colour.drums} x={mid.x} y={mid.y + (1 - solo) * 1500} size={mid.size} /></Sequence>}
    </>
  )
}

const CARD = { width: 300, height: 419 }
const card = (n: string): CSSProperties => ({ backgroundImage: `url(${staticFile(n)})`, backgroundSize: "100% 100%" })

/** The real printed cards: a sheet comes out, is cut, and one card is scanned and turned over. */
function Cards() {
  const tall = useTall(), at = useAt("cards"), frame = useCurrentFrame(), { width, height } = useVideoConfig()
  const out = useStep(at(56.0), 36), over = useStep(at(56.7), 36, smooth), cut = useStep(at(57.6), 22, snap), away = useStep(at(58.2), 34, smooth), phone = useStep(at(58.0), 34)
  const turn = useStep(at(60.7), 40, Easing.bezier(0.5, 0, 0.2, 1.15)), leave = useStep(at(60.4), 30, Easing.in(Easing.cubic))
  const title = useStep(at(54.1), 20, snap) * (1 - useStep(at(55.3), 12))
  const scale = tall ? 0.94 : 0.92, gap = 6 + cut * 34
  const cx = width / 2, cy = tall ? 700 : height * 0.46
  const hero = { x: tall ? 540 : 620, y: tall ? 560 : 470, scale: tall ? 1.7 : 1.75 }
  const beam = interpolate(frame, [at(58.7), at(59.2), at(59.5)], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  const home = useStep(at(60.7), 40, smooth)
  return (
    <AbsoluteFill style={{ background: "#1e624a" }}>
      <Label size={tall ? 92 : 130} ground={colour.bass} style={{ left: cx, top: cy, transform: `translate(-50%,-50%) rotate(-3deg) scale(${title})` }}>Cards?</Label>
      {/* The button on the playlist's page. */}
      <Label size={tall ? 62 : 84} ground={colour.daylight} style={{ left: cx, top: cy, transform: `translate(-50%,-50%) scale(${useStep(at(55.4), 18, snap) * (1 - useStep(at(56.15), 14)) * (1 - 0.06 * useStep(at(55.88), 4))})` }}>Download cards</Label>
      <Touch x={cx + 120} y={cy + 30} at={at(55.9)} />
      {/* The paper behind the cards goes away once they are cut. */}
      <div style={{ position: "absolute", left: cx, top: cy, width: 1010 * scale, height: 930 * scale, background: "#fff", transform: `translate(-50%,-50%) translateY(${(1 - out) * -1300}px) scaleX(${Math.abs(1 - 2 * over)})`, opacity: 1 - cut, boxShadow: `14px 14px 0 ${colour.ink}66` }} />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const column = i % 3, row = Math.floor(i / 3), chosen = i === 1
        const sx = cx + (column - 1) * (CARD.width + gap) * scale * Math.abs(1 - 2 * over) , sy = cy + (row - 0.5) * (CARD.height + gap) * scale + (1 - out) * -1300
        const fly = chosen ? 0 : away * 2400
        const x = chosen ? sx + (hero.x - sx) * away : sx + (column - 1 || (row ? 0.2 : -0.2)) * fly, y = chosen ? sy + (hero.y - sy) * away : sy + (row ? 1 : -1) * fly * 0.8
        const mx = chosen ? x + ((tall ? 540 : 960) - hero.x) * home : x
        const size = chosen ? scale + (hero.scale - scale) * away : scale
        const flip = chosen ? turn : 0
        // First the fronts, then the sheet is turned to the codes; the chosen card is turned back for the answer.
        const back = over > 0.5 && flip < 0.5
        const wide = chosen && away > 0 ? Math.abs(1 - 2 * Math.min(1, flip)) : Math.abs(1 - 2 * over)
        return <div key={i} style={{ position: "absolute", left: mx - CARD.width / 2, top: y - CARD.height / 2, ...CARD, ...card(back ? "card-back.png" : `card-info-${i + 1}.png`), transform: `scale(${size * Math.max(0.01, wide)},${size}) rotate(${(cut * (i % 2 ? 2 : -2)) * (1 - (chosen ? away : 0))}deg)`, boxShadow: cut > 0 ? `9px 9px 0 ${colour.ink}66` : undefined }} />
      })}
      <div style={{ position: "absolute", left: hero.x - 210, top: hero.y - 190 + beam * 330, width: 420, height: 14, background: colour.drums, opacity: beam > 0 ? 0.9 : 0 }} />
      {phone > 0 && leave < 1 && <Sequence from={Math.round(at(58.4))} layout="none"><Phone file="song-card-phone.mp4" name="Scan!" ground={colour.melody} x={tall ? 760 : 1330} y={(tall ? 1000 : 490) + (1 - phone) * 1300 + leave * 1500} size={tall ? 0.8 : 1.02} /></Sequence>}
    </AbsoluteFill>
  )
}

/** Callum's order, and the two that are wrong. The numbers are the cards'. */
const ORDER = [4, 1, 6, 2]
const YEARS: Record<number, number> = { 4: 2008, 1: 2019, 6: 2017, 2: 2021 }

function Table() {
  const tall = useTall(), at = useAt("table"), frame = useCurrentFrame(), { width } = useVideoConfig()
  const flash = interpolate(frame, [at(67.7), at(67.75), at(68.2)], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  const phone = useStep(at(66.0), 40), swap = useStep(at(71.5), 34, Easing.bezier(0.5, 0, 0.2, 1.2))
  const size = tall ? 0.74 : 0.98, step = (tall ? 250 : 330), left = tall ? width / 2 - 1.5 * step : 200, top = tall ? 420 : 460
  return (
    <AbsoluteFill style={{ background: "#1e624a" }}>
      {ORDER.map((n, i) => {
        const land = useStep(at(63.2) + i * 9, 20, snap), sort = useStep(at(65.7) + i * 7, 22, smooth)
        // They come down in a heap and are laid in a row, then the two wrong ones change places.
        const place = n === 1 ? i + swap : n === 6 ? i - swap : i
        const x = left + (1.5 + (place - 1.5) * (0.35 + 0.65 * sort)) * step, y = top + (1 - land) * -1100 + (1 - sort) * (i % 2 ? 70 : -60) + (n === 1 ? -1 : n === 6 ? 1 : 0) * Math.sin(Math.min(1, swap) * Math.PI) * 260
        return (
          <div key={n} style={{ position: "absolute", left: x - CARD.width / 2, top: y - CARD.height / 2, ...CARD, ...card(`card-marker-${n}.png`), transform: `scale(${size}) rotate(${(1 - sort) * (i * 13 - 20) + (i % 2 ? 2 : -3)}deg)`, boxShadow: `10px 10px 0 ${colour.ink}66`, zIndex: n === 1 ? 2 : 1 }}>
            <Year at={at(70.5) + i * 4} wrong={(n === 1 || n === 6) && swap < 0.5}>{YEARS[n]}</Year>
          </div>
        )
      })}
      <Sequence from={Math.round(at(65.0))} layout="none"><Phone file="scan-table-phone.mp4" name="Photo" ground={colour.vocals} x={tall ? 540 : 1640} y={(tall ? 1010 : 500) + (1 - phone) * 1500} size={tall ? 0.78 : 1.05} style={{ zIndex: 5 }} /></Sequence>
      <AbsoluteFill style={{ background: "#fff", opacity: flash * 0.85, zIndex: 9 }} />
    </AbsoluteFill>
  )
}
function Year({ at, wrong, children }: { at: number; wrong: boolean; children: ReactNode }) {
  const here = useStep(at, 14, snap)
  return <Label size={56} ground={wrong ? colour.drums : colour.guitar} style={{ left: "50%", bottom: -30, transform: `translateX(-50%) scale(${here})` }}>{children}</Label>
}
