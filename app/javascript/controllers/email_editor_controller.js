import { Controller } from "@hotwired/stimulus"
import { fillFields, readField } from "controllers/email/fields"
import { fitFrame } from "controllers/email/frame"
import { shrinkPicture } from "controllers/email/pictures"

const PREVIEW_WAIT = 250
const SAVE_WAIT = 900
const RETRY_WAIT = 5000
const HISTORY = 100
// Typing in one field is one step to undo, until a pause.
const STEP = 900

const LINK = /^(https?:\/\/[^\s/]+\S*|mailto:\S+@\S+|\/(?!\/)\S*|[^\s@]+@[^\s@]+\.[^\s@]+|[\w-]+(\.[\w-]+)+([/?#]\S*)?)$/i

// The look of the canvas on top of the email. Never part of the email that is sent.
const CANVAS_STYLE = `
  html, body { overflow: hidden !important; }
  a, img { cursor: inherit; -webkit-user-drag: none; }
  [data-block-id] { cursor: pointer; }
  [data-block-id]:focus { outline: none; }
  [data-block-id]:hover > td { box-shadow: inset 0 0 0 3px #6FC3FF; }
  [data-block-id]:focus-visible > td, [data-block-id][data-chosen] > td { outline: 3px solid #0E2226; outline-offset: -3px; box-shadow: inset 0 0 0 7px #6FC3FF; }
  [data-block-id][data-drop="before"] > td { box-shadow: inset 0 7px 0 #FF6242; }
  [data-block-id][data-drop="after"] > td { box-shadow: inset 0 -7px 0 #FF6242; }
  [data-block-id][data-held] { opacity: 0.4; }
`

// Writes a newsletter out of blocks. The list of blocks lives here; the server turns it into the real email for the
// canvas, and cleans and saves it. Blocks: Newsletters::BlockCleaner. Fields: app/views/admin/email_editor/panels.
export default class extends Controller {
  static targets = [
    "email", "canvas", "empty", "loading", "status", "undo", "redo", "size", "meta", "side", "details", "block", "blockName",
    "fields", "panel", "keep", "live", "saved", "savedArea", "pictures", "pictureGrid", "pictureError", "drop",
  ]
  static values = { data: Object }

  connect() {
    const { blocks, lockVersion, saved, paths, words, names, fresh } = this.dataValue
    Object.assign(this, { blocks, lockVersion, savedBlocks: saved, paths, words, names, fresh })
    this.past = []
    this.future = []
    this.chosen = null
    this.changes = 0
    this.savedChanges = 0
    this.metaReady = true
    this.drawSaved()
    this.drawKeys()
    if (this.canvasTarget.clientWidth < 500) this.setSize("mobile")
    this.draw()
  }

  disconnect() {
    clearTimeout(this.drawTimer)
    clearTimeout(this.saveTimer)
    this.drawing?.abort()
    this.sizes?.disconnect()
    if (this.picturesTarget.open) this.picturesTarget.close()
  }

  // ---------- Changing ----------

  // Every change goes through here. `key` joins quick changes of the same thing into one step.
  change(next, key = null) {
    const now = Date.now()
    if (!key || key !== this.lastKey || now - this.lastTime > STEP) {
      this.past.push(JSON.stringify(this.blocks))
      if (this.past.length > HISTORY) this.past.shift()
    }
    this.lastKey = key
    this.lastTime = now
    this.future = []
    this.blocks = next
    this.changed()
  }

  changed() {
    this.changes += 1
    this.drawKeys()
    this.drawSoon()
    this.saveSoon()
  }

  undo() {
    this.travel(this.past, this.future)
  }

  redo() {
    this.travel(this.future, this.past)
  }

  travel(from, to) {
    if (from.length === 0) return
    to.push(JSON.stringify(this.blocks))
    this.blocks = JSON.parse(from.pop())
    this.lastKey = null
    this.changed()
    this.choose(this.blocks.some((block) => block.id === this.chosen) ? this.chosen : null, { focus: false })
  }

  metaChanged() {
    this.changed()
  }

  get chosenIndex() {
    return this.blocks.findIndex((block) => block.id === this.chosen)
  }

  // ---------- Blocks ----------

  add({ currentTarget }) {
    const block = this.blockFrom(currentTarget)
    if (block) this.insert(block, this.chosenIndex < 0 ? this.blocks.length : this.chosenIndex + 1)
  }

  blockFrom(key) {
    const saved = this.savedBlocks.find((item) => String(item.id) === key.dataset.savedId)
    const block = saved ? saved.block : this.fresh[key.dataset.blockType]
    return block && { ...structuredClone(block), id: newId() }
  }

  insert(block, index) {
    this.change(this.blocks.toSpliced(index, 0, block))
    this.choose(block.id)
    this.say("added", block)
  }

  moveUp() {
    this.move(this.chosen, this.chosenIndex - 1)
  }

  moveDown() {
    this.move(this.chosen, this.chosenIndex + 1)
  }

  move(id, index) {
    const from = this.blocks.findIndex((block) => block.id === id)
    if (from < 0 || index < 0 || index >= this.blocks.length || index === from) return
    const block = this.blocks[from]
    this.change(this.blocks.toSpliced(from, 1).toSpliced(index, 0, block))
    this.drawTools()
    this.say("moved", block, { place: index + 1, total: this.blocks.length })
  }

  copyBlock() {
    const index = this.chosenIndex
    if (index >= 0) this.insert({ ...structuredClone(this.blocks[index]), id: newId() }, index + 1)
  }

  removeBlock() {
    const index = this.chosenIndex
    if (index < 0) return
    const block = this.blocks[index]
    this.change(this.blocks.toSpliced(index, 1))
    this.choose(this.blocks[Math.min(index, this.blocks.length - 1)]?.id ?? null)
    this.say("removed", block)
  }

  shuffleCharacters() {
    this.set("seed", newId(), null)
    this.drawNow()
  }

  // ---------- Choosing and editing one block ----------

  choose(id, { focus = true } = {}) {
    this.chosen = id
    const block = this.blocks[this.chosenIndex]
    this.detailsTarget.hidden = Boolean(block)
    this.blockTarget.hidden = !block
    this.sideTarget.toggleAttribute("data-open", Boolean(block))
    this.keepTarget.hidden = true
    this.fieldsTarget.replaceChildren()
    if (block) {
      this.blockNameTarget.textContent = this.names[block.type]
      const panel = this.panelTargets.find((template) => template.dataset.type === block.type)
      this.fieldsTarget.append(panel.content.cloneNode(true))
      fillFields(this.fieldsTarget, block)
      this.drawTools()
      if (focus) this.blockNameTarget.focus({ preventScroll: true })
    }
    this.markChosen()
  }

  deselect() {
    const id = this.chosen
    this.choose(null)
    this.row(id)?.focus({ preventScroll: true })
  }

  fieldsTargetConnected(fields) {
    fields.addEventListener("input", this.edit)
    fields.addEventListener("change", this.edit)
  }

  edit = ({ target }) => {
    const field = target.closest("[data-field]")
    if (!field) return
    const value = readField(field)
    if ("link" in field.dataset) this.checkLink(field)
    this.set(field.dataset.field, value, `${this.chosen}/${field.dataset.field}`)
  }

  set(name, value, key) {
    const index = this.chosenIndex
    if (index < 0 || this.blocks[index][name] === value) return
    this.change(this.blocks.with(index, { ...this.blocks[index], [name]: value }), key)
  }

  checkLink(field) {
    const text = field.value.trim()
    const bad = text !== "" && !LINK.test(text)
    field.parentElement.querySelector("[data-link-error]").hidden = !bad
    field.setAttribute("aria-invalid", bad)
  }

  drawTools() {
    const index = this.chosenIndex
    this.blockTarget.querySelector('[data-tool="moveUp"]').disabled = index <= 0
    this.blockTarget.querySelector('[data-tool="moveDown"]').disabled = index === this.blocks.length - 1
  }

  drawKeys() {
    this.undoTarget.disabled = this.past.length === 0
    this.redoTarget.disabled = this.future.length === 0
    this.emptyTarget.hidden = this.blocks.length > 0
  }

  // ---------- The canvas ----------

  drawSoon() {
    clearTimeout(this.drawTimer)
    this.drawTimer = setTimeout(() => this.draw(), PREVIEW_WAIT)
  }

  drawNow() {
    clearTimeout(this.drawTimer)
    this.draw()
  }

  async draw() {
    this.drawing?.abort()
    const drawing = (this.drawing = new AbortController())
    try {
      const response = await this.send(`${this.paths.preview}?editing=1`, "POST", { email: this.content }, drawing.signal)
      if (!response.ok) throw new Error(response.status)
      this.show(await response.text())
    } catch (error) {
      if (error.name !== "AbortError" && !this.page) this.loadingTarget.textContent = this.words.offline
    }
  }

  // The first email loads into the frame; later ones only change its contents, so nothing jumps or flashes.
  show(html) {
    if (this.page) {
      const next = new DOMParser().parseFromString(html, "text/html")
      this.page.body.replaceChildren(...next.body.childNodes)
      return this.dress()
    }
    this.emailTarget.addEventListener("load", () => this.canvasReady(), { once: true })
    this.emailTarget.srcdoc = html
  }

  canvasReady() {
    const page = this.emailTarget.contentDocument
    if (!page) return
    this.page = page
    page.head.append(Object.assign(page.createElement("style"), { textContent: CANVAS_STYLE }))
    page.addEventListener("click", (event) => {
      event.preventDefault()
      const row = event.target.closest?.("[data-block-id]")
      this.choose(row ? row.dataset.blockId : null)
    })
    page.addEventListener("submit", (event) => event.preventDefault())
    page.addEventListener("keydown", (event) => this.canvasKey(event))
    page.addEventListener("dragstart", (event) => this.dragOld(event))
    page.addEventListener("dragover", (event) => this.dragOver(event))
    page.addEventListener("dragleave", (event) => event.relatedTarget || this.clearDrop())
    page.addEventListener("drop", (event) => this.dropped(event))
    page.addEventListener("dragend", () => this.dragEnd())
    this.sizes = new ResizeObserver(() => this.fit())
    this.sizes.observe(page.body)
    this.sizes.observe(this.canvasTarget)
    this.loadingTarget.hidden = true
    this.dress()
  }

  // Makes the blocks reachable: with the keyboard, for a screen reader, and for dragging.
  dress() {
    const focused = this.page.activeElement?.dataset?.blockId
    this.rows.forEach((row, index) => {
      const block = this.blocks.find((item) => item.id === row.dataset.blockId)
      row.tabIndex = 0
      row.draggable = true
      row.setAttribute("role", "button")
      if (block) row.setAttribute("aria-label", this.word("place", block, { place: index + 1, total: this.blocks.length }))
      row.querySelectorAll("a").forEach((link) => (link.tabIndex = -1))
    })
    this.page.querySelectorAll("a:not([data-block-id] a)").forEach((link) => (link.tabIndex = -1))
    this.markChosen()
    if (focused) this.row(focused)?.focus({ preventScroll: true })
    this.fit()
  }

  get rows() {
    return this.page ? [...this.page.querySelectorAll("[data-block-id]")] : []
  }

  row(id) {
    return this.rows.find((row) => row.dataset.blockId === id)
  }

  markChosen() {
    this.rows.forEach((row) => row.toggleAttribute("data-chosen", row.dataset.blockId === this.chosen))
    const row = this.row(this.chosen)
    if (row && this.chosen !== this.lastShown) this.reveal(row)
    this.lastShown = row ? this.chosen : this.chosen === null ? null : this.lastShown
  }

  // The frame is as tall as the email, so the page scrolls and not the frame.
  reveal(row) {
    const box = row.getBoundingClientRect()
    const top = this.emailTarget.getBoundingClientRect().top + box.top * (this.scale ?? 1)
    const bar = 96
    // On a small screen the settings cover the lower part.
    const bottom = getComputedStyle(this.sideTarget).position === "fixed" ? this.sideTarget.getBoundingClientRect().top : window.innerHeight
    if (top >= bar && top + Math.min(box.height, 200) <= bottom) return
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches
    window.scrollBy({ top: top - bar - 24, behavior: smooth ? "smooth" : "auto" })
  }

  fit() {
    this.scale = fitFrame(this.emailTarget, this.canvasTarget, this.canvasTarget.dataset.size)
  }

  canvasKey(event) {
    const id = event.target.closest?.("[data-block-id]")?.dataset.blockId
    if (id && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault()
      return this.choose(id)
    }
    if (id && event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault()
      if (this.chosen !== id) this.choose(id, { focus: false })
      return event.key === "ArrowUp" ? this.moveUp() : this.moveDown()
    }
    if (id && (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault()
      this.chosen = id
      return this.removeBlock()
    }
    this.shortcut(event)
  }

  shortcut(event) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === "s") {
      event.preventDefault()
      return this.save()
    }
    // Fields have their own undo.
    if (event.target.closest?.("input, textarea, select, [contenteditable]")) return
    if (key === "z") {
      event.preventDefault()
      event.shiftKey ? this.redo() : this.undo()
    } else if (key === "y") {
      event.preventDefault()
      this.redo()
    }
  }

  resize({ currentTarget }) {
    this.setSize(currentTarget.dataset.size)
    this.fit()
  }

  setSize(size) {
    this.canvasTarget.dataset.size = size
    this.sizeTargets.forEach((key) => key.setAttribute("aria-pressed", key.dataset.size === size))
  }

  // ---------- Dragging ----------

  dragNew(event) {
    this.held = { block: this.blockFrom(event.currentTarget) }
    event.dataTransfer.effectAllowed = "copy"
    event.dataTransfer.setData("text/plain", event.currentTarget.textContent.trim())
    this.canvasTarget.toggleAttribute("data-dropping", true)
  }

  dragOld(event) {
    const row = event.target.closest?.("[data-block-id]")
    if (!row) return
    this.held = { id: row.dataset.blockId }
    row.toggleAttribute("data-held", true)
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("text/plain", row.getAttribute("aria-label") ?? "")
  }

  dragOver(event) {
    if (!this.held) return
    event.preventDefault()
    event.dataTransfer.dropEffect = this.held.id ? "move" : "copy"
    const { row, after } = this.nearest(event.clientY)
    if (this.dropRow === row && this.dropAfter === after) return
    this.clearDrop()
    this.dropRow = row
    this.dropAfter = after
    if (row) row.dataset.drop = after ? "after" : "before"
  }

  // The row under the pointer, or the closest one above or below.
  nearest(y) {
    const rows = this.rows
    if (rows.length === 0) return { row: null, after: false }
    for (const row of rows) {
      const box = row.getBoundingClientRect()
      if (y < box.top + box.height / 2) return { row, after: false }
      if (y < box.bottom) return { row, after: true }
    }
    return { row: rows.at(-1), after: true }
  }

  dropped(event) {
    if (!this.held) return
    event.preventDefault()
    const { row, after } = this.nearest(event.clientY)
    const target = row ? this.blocks.findIndex((block) => block.id === row.dataset.blockId) + (after ? 1 : 0) : 0
    const { id, block } = this.held
    this.dragEnd()
    if (block) return this.insert(block, target)
    const from = this.blocks.findIndex((item) => item.id === id)
    this.choose(id, { focus: false })
    this.move(id, target > from ? target - 1 : target)
  }

  // Also takes a drop on the empty canvas around the email.
  canvasTargetConnected(canvas) {
    canvas.addEventListener("dragover", (event) => this.held && event.preventDefault())
    canvas.addEventListener("drop", (event) => {
      if (!this.held?.block) return
      event.preventDefault()
      const { block } = this.held
      this.dragEnd()
      this.insert(block, this.blocks.length)
    })
  }

  clearDrop() {
    this.dropRow?.removeAttribute("data-drop")
    this.dropRow = null
  }

  dragEnd() {
    this.clearDrop()
    this.rows.forEach((row) => row.removeAttribute("data-held"))
    this.canvasTarget.removeAttribute("data-dropping")
    this.held = null
  }

  // ---------- Saving ----------

  get content() {
    const content = { blocks: this.blocks }
    this.metaTargets.forEach((field) => (content[field.dataset.meta] = field.type === "checkbox" ? field.checked : field.value))
    return content
  }

  get dirty() {
    return this.changes !== this.savedChanges
  }

  saveSoon(wait = SAVE_WAIT) {
    if (this.stale) return
    this.tell("unsaved")
    clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => this.save(), wait)
  }

  // One at a time, so a slow answer cannot overwrite a newer one. Returns true when everything is saved.
  async save() {
    clearTimeout(this.saveTimer)
    if (this.saving) await this.saving
    if (!this.dirty || this.stale) return !this.stale
    this.saving = this.saveOnce()
    const saved = await this.saving
    this.saving = null
    return saved && this.dirty ? this.save() : saved
  }

  async saveOnce() {
    const changes = this.changes
    this.tell("saving")
    try {
      const response = await this.send(this.paths.save, "PATCH", { email: { ...this.content, lock_version: this.lockVersion } })
      const answer = await response.json().catch(() => ({}))
      if (response.ok) {
        this.lockVersion = answer.lock_version
        this.savedChanges = changes
        if (!this.dirty) this.tell("saved")
        return true
      }
      this.stale = response.status === 409
      if (response.status >= 500) throw new Error(response.status)
      this.tellText(answer.error ?? this.words.failed, true)
    } catch {
      this.tell("failed", true)
      this.saveTimer = setTimeout(() => this.save(), RETRY_WAIT)
    }
    return false
  }

  tell(word, bad = false) {
    this.tellText(this.words[word], bad)
  }

  tellText(text, bad = false) {
    if (this.statusTarget.textContent !== text) this.statusTarget.textContent = text
    this.statusTarget.toggleAttribute("data-bad", bad)
  }

  leave(event) {
    if (this.dirty) event.preventDefault()
  }

  // Following a link inside the app: save first, then go.
  async leaveByLink(event) {
    if (!this.dirty || this.stale) return
    event.preventDefault()
    if (await this.save()) window.Turbo.visit(event.detail.url)
  }

  async finish(event) {
    if (!this.dirty) return
    event.preventDefault()
    const { currentTarget } = event
    if (!(await this.save())) return
    currentTarget.tagName === "FORM" ? currentTarget.requestSubmit() : window.Turbo.visit(currentTarget.href)
  }

  async openPreview(event) {
    if (!this.dirty) return
    event.preventDefault()
    // Opened at once, because a browser blocks windows that open later.
    const tab = window.open("", "_blank")
    const { href } = event.currentTarget
    if (await this.save()) tab.location = href
    else tab.close()
  }

  // ---------- Blocks kept for later ----------

  keepBlock() {
    this.keepTarget.hidden = !this.keepTarget.hidden
    const input = this.keepTarget.querySelector("input")
    input.value = ""
    if (!this.keepTarget.hidden) input.focus()
  }

  async saveBlock(event) {
    event.preventDefault()
    const name = this.keepTarget.querySelector("input").value.trim()
    const block = this.blocks[this.chosenIndex]
    if (!name || !block) return
    const response = await this.send(this.paths.savedBlocks, "POST", { name, block }).catch(() => null)
    const answer = await response?.json().catch(() => null)
    if (!response?.ok) return this.tellText(answer?.error ?? this.words.offline, true)
    this.savedBlocks.push(answer)
    this.savedBlocks.sort((a, b) => a.name.localeCompare(b.name))
    this.drawSaved()
    this.keepTarget.hidden = true
    this.liveTarget.textContent = this.words.kept
  }

  async deleteSaved({ currentTarget }) {
    const id = currentTarget.dataset.savedId
    const response = await this.send(`${this.paths.savedBlocks}/${id}`, "DELETE").catch(() => null)
    if (!response?.ok) return this.tellText(this.words.offline, true)
    this.savedBlocks = this.savedBlocks.filter((item) => String(item.id) !== id)
    this.drawSaved()
  }

  drawSaved() {
    this.savedAreaTarget.hidden = this.savedBlocks.length === 0
    this.savedTarget.replaceChildren(...this.savedBlocks.map((item) => this.savedRow(item)))
  }

  savedRow({ id, name }) {
    const row = document.createElement("li")
    const key = Object.assign(document.createElement("button"), { type: "button", className: "palette-key", draggable: true, textContent: name })
    key.dataset.savedId = id
    key.dataset.action = "email-editor#add dragstart->email-editor#dragNew dragend->email-editor#dragEnd"
    const remove = Object.assign(document.createElement("button"), { type: "button", className: "palette-remove" })
    remove.dataset.savedId = id
    remove.dataset.action = "email-editor#deleteSaved"
    remove.setAttribute("aria-label", this.words.delete_saved.replace("%{name}", name))
    remove.append(icon("trash"))
    row.append(key, remove)
    return row
  }

  // ---------- Pictures ----------

  choosePicture() {
    this.pictureErrorTarget.hidden = true
    this.picturesTarget.showModal()
  }

  closePictures() {
    this.picturesTarget.close()
  }

  picturesBackdrop({ target }) {
    if (target === this.picturesTarget) this.picturesTarget.close()
  }

  usePicture({ currentTarget }) {
    this.setPicture(currentTarget.dataset.path)
    this.picturesTarget.close()
  }

  removePicture() {
    this.setPicture("")
  }

  setPicture(path) {
    this.set("src", path, null)
    fillFields(this.fieldsTarget, this.blocks[this.chosenIndex])
  }

  pickPicture({ currentTarget }) {
    this.upload(currentTarget.files[0])
    currentTarget.value = ""
  }

  overPicture(event) {
    event.preventDefault()
    this.dropTarget.toggleAttribute("data-over", true)
  }

  leavePicture() {
    this.dropTarget.removeAttribute("data-over")
  }

  dropPicture(event) {
    event.preventDefault()
    this.leavePicture()
    this.upload(event.dataTransfer.files[0])
  }

  async upload(file) {
    if (!file) return
    this.pictureErrorTarget.hidden = true
    this.dropTarget.toggleAttribute("aria-busy", true)
    this.liveTarget.textContent = this.words.uploading
    try {
      const body = new FormData()
      body.append("file", await shrinkPicture(file))
      const response = await fetch(this.paths.images, { method: "POST", body, headers: { "X-CSRF-Token": csrf(), Accept: "application/json" } })
      const answer = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(answer.error ?? this.words.upload_failed)
      this.pictureGridTarget.prepend(this.pictureKey(answer.path))
      this.setPicture(answer.path)
      this.picturesTarget.close()
    } catch (error) {
      this.pictureErrorTarget.textContent = error instanceof TypeError ? this.words.upload_failed : error.message
      this.pictureErrorTarget.hidden = false
    } finally {
      this.dropTarget.removeAttribute("aria-busy")
    }
  }

  pictureKey(path) {
    const item = this.pictureGridTarget.firstElementChild.cloneNode(true)
    item.querySelector("button").dataset.path = path
    item.querySelector("img").src = path
    return item
  }

  // ---------- Small things ----------

  say(word, block, more = {}) {
    this.liveTarget.textContent = this.word(word, block, more)
  }

  word(word, block, more = {}) {
    const values = { name: this.names[block.type], ...more }
    return this.words[word].replace(/%\{(\w+)\}/g, (_, key) => values[key])
  }

  send(path, method, body, signal) {
    return fetch(path, {
      method,
      signal,
      headers: { "Content-Type": "application/json", Accept: "application/json, text/html", "X-CSRF-Token": csrf() },
      body: body && JSON.stringify(body),
    })
  }
}

const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content ?? ""
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("")

const icon = (name) => {
  const space = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(space, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("class", "icon")
  svg.setAttribute("aria-hidden", "true")
  const use = document.createElementNS(space, "use")
  use.setAttribute("href", `#${name}`)
  svg.append(use)
  return svg
}
