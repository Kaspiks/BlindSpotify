// Runs inside the recorded page, before any of its own scripts. Every clock the page can read is replaced by one that
// moves only when the recorder says so, so a slow machine makes a slow recording and never a jerky one.
(() => {
  const real = { now: performance.now.bind(performance), Date, raf: window.requestAnimationFrame.bind(window), setTimeout: window.setTimeout.bind(window) }
  const wall = real.Date.now() - real.now()
  let time = real.now()
  let frozen = false
  let nextId = 1
  const timers = new Map()
  let frames = new Map()
  const failures = []
  const call = (run, ...args) => { try { run(...args) } catch (error) { failures.push(String(error)); console.error(error) } }

  performance.now = () => time
  window.Date = class extends real.Date {
    constructor(...args) { args.length ? super(...args) : super(wall + time) }
    static now() { return Math.round(wall + time) }
  }
  window.requestAnimationFrame = (run) => { frames.set(nextId, run); return nextId++ }
  window.cancelAnimationFrame = (id) => { frames.delete(id) }
  const timer = (every) => (run, ms = 0, ...args) => {
    const wait = Math.max(Number(ms) || 0, every ? 1 : 0)
    timers.set(nextId, { due: time + wait, every: every ? wait : 0, run, args })
    return nextId++
  }
  window.setTimeout = timer(false)
  window.setInterval = timer(true)
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id) }

  function moveTo(target) {
    for (let guard = 0; guard < 5000; guard += 1) {
      let id = null, first = null
      for (const [key, t] of timers) if (t.due <= target && (!first || t.due < first.due)) [id, first] = [key, t]
      if (!first) break
      time = Math.max(time, first.due)
      if (first.every) first.due += first.every
      else timers.delete(id)
      if (typeof first.run === "function") call(first.run, ...first.args)
    }
    time = target
    const due = frames
    frames = new Map()
    for (const run of due.values()) call(run, time)
  }

  // CSS animations and transitions have a clock of their own: hold each one and move it by hand.
  const held = new Map()
  function moveAnimations(ms) {
    const alive = new Set()
    for (const a of document.getAnimations()) {
      alive.add(a)
      if (!held.has(a)) {
        if (a.playState !== "running") continue
        held.set(a, Number(a.currentTime) || 0)
        a.pause()
        a.currentTime = held.get(a)
        continue
      }
      const at = held.get(a) + ms * (a.playbackRate || 1)
      held.set(a, at)
      const end = a.effect?.getComputedTiming().endTime
      if (typeof end === "number" && Number.isFinite(end) && at >= end) { held.delete(a); try { a.finish() } catch { a.cancel() } }
      else a.currentTime = at
    }
    for (const a of held.keys()) if (!alive.has(a)) held.delete(a)
  }

  // Before the recording the page runs by itself, but never in leaps: the game would think the screen cannot keep up
  // and turn its picture quality down for good.
  let last = real.now()
  const live = () => {
    const now = real.now()
    if (!frozen) moveTo(time + Math.min(now - last, 16))
    last = now
    real.raf(live)
  }
  real.raf(live)

  // The sound card keeps real time, so what the page "hears" is read straight from the song at the page's own time.
  const inputs = new WeakMap(), starts = new WeakMap()
  const heardParts = []
  const { connect } = AudioNode.prototype
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioNode) inputs.set(to, [...(inputs.get(to) ?? []), this])
    return connect.call(this, to, ...rest)
  }
  const audioZero = new WeakMap()
  const clockOf = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "currentTime")
  const audioNow = (ctx) => {
    if (!audioZero.has(ctx)) audioZero.set(ctx, time / 1000 - clockOf.get.call(ctx))
    return Math.max(0, time / 1000 - audioZero.get(ctx))
  }
  Object.defineProperty(BaseAudioContext.prototype, "currentTime", {
    get() { return this instanceof OfflineAudioContext ? clockOf.get.call(this) : audioNow(this) }
  })
  const { start } = AudioBufferSourceNode.prototype
  AudioBufferSourceNode.prototype.start = function (at = 0, offset = 0, ...rest) {
    starts.set(this, { at, offset })
    if ((this.buffer?.duration ?? 0) > 5) heardParts.push({ page: time, at: at - audioNow(this.context), offset })
    return start.call(this, at, offset, ...rest)
  }
  const { getFloatTimeDomainData } = AnalyserNode.prototype
  AnalyserNode.prototype.getFloatTimeDomainData = function (out) {
    const seek = (node, depth = 0) => {
      if (node instanceof AudioBufferSourceNode) return node
      if (depth > 6) return null
      for (const n of [...(inputs.get(node) ?? [])].reverse()) { const found = seek(n, depth + 1); if (found) return found }
      return null
    }
    const source = seek(this), from = source && starts.get(source)
    if (!from || !source.buffer) return getFloatTimeDomainData.call(this, out)
    const data = source.buffer.getChannelData(0), hz = source.buffer.sampleRate
    // Added up step by step, so a song that slows down goes on from where it was.
    const now = audioNow(this.context)
    from.heard ??= { now: from.at, second: from.offset }
    from.heard = { now, second: from.heard.second + (now - from.heard.now) * source.playbackRate.value }
    const at = Math.floor(from.heard.second * hz)
    for (let i = 0; i < out.length; i += 1) out[i] = at < 0 ? 0 : data[(at + i) % data.length]
  }

  window.__film = {
    freeze() { frozen = true; moveAnimations(0) },
    step(ms) { moveTo(time + ms); moveAnimations(ms) },
    get time() { return time },
    songStarts: heardParts,
    failures
  }
})()
