import { Controller } from "@hotwired/stimulus"

const TOGGLES = ["bold", "italic", "underline", "insertUnorderedList", "insertOrderedList", "justifyLeft", "justifyCenter", "justifyRight"]

// A small text editor. `execCommand` is old but every browser has it, and it keeps the browser's own undo.
// The server decides which tags and styles stay (Newsletters::BlockCleaner).
export default class extends Controller {
  static targets = ["text", "tools", "link", "linkKey", "address", "style"]

  connect() {
    this.keys.forEach((key, index) => (key.tabIndex = index === 0 ? 0 : -1))
    this.watch = () => this.element.contains(document.activeElement) && this.look()
    document.addEventListener("selectionchange", this.watch)
  }

  disconnect() {
    document.removeEventListener("selectionchange", this.watch)
  }

  get keys() {
    return [...this.toolsTarget.querySelectorAll("button, select")]
  }

  ready() {
    document.execCommand("defaultParagraphSeparator", false, "p")
    if (this.textTarget.innerHTML.trim() === "") {
      this.textTarget.innerHTML = "<p><br></p>"
      getSelection().collapse(this.textTarget.firstChild, 0)
    }
  }

  // Pressing a tool must not take the selection out of the text.
  hold(event) {
    event.preventDefault()
  }

  run({ currentTarget }) {
    this.command(currentTarget.dataset.command)
  }

  colour({ currentTarget }) {
    this.command("foreColor", currentTarget.dataset.colour)
  }

  font({ currentTarget }) {
    if (currentTarget.value) this.command("fontName", currentTarget.value)
    currentTarget.value = ""
  }

  block({ currentTarget }) {
    this.command("formatBlock", `<${currentTarget.value}>`)
  }

  // The browser only knows seven sizes, so the largest one marks the place and is replaced by the real size.
  size({ currentTarget }) {
    const { value } = currentTarget
    currentTarget.value = ""
    if (!value) return
    this.back()
    document.execCommand("styleWithCSS", false, false)
    document.execCommand("fontSize", false, "7")
    this.textTarget.querySelectorAll('font[size="7"]').forEach((font) => {
      const span = document.createElement("span")
      span.style.fontSize = value
      span.append(...font.childNodes)
      span.querySelectorAll("[style]").forEach((inner) => (inner.style.fontSize = ""))
      font.replaceWith(span)
    })
    this.changed()
  }

  clear() {
    this.command("removeFormat")
    document.execCommand("unlink")
    document.execCommand("formatBlock", false, "<p>")
    this.changed()
  }

  command(name, value = null) {
    this.back()
    document.execCommand("styleWithCSS", false, ["foreColor", "fontName", "justifyLeft", "justifyCenter", "justifyRight"].includes(name))
    document.execCommand(name, false, value)
    this.changed()
  }

  changed() {
    this.remember()
    this.look()
    this.textTarget.dispatchEvent(new Event("input", { bubbles: true }))
  }

  // ---------- Selection ----------

  remember() {
    const selection = getSelection()
    if (selection.rangeCount && this.textTarget.contains(selection.anchorNode)) this.range = selection.getRangeAt(0).cloneRange()
  }

  back() {
    if (document.activeElement !== this.textTarget) this.textTarget.focus()
    if (!this.range || this.textTarget.contains(getSelection().anchorNode) && !getSelection().isCollapsed) return
    getSelection().removeAllRanges()
    getSelection().addRange(this.range)
  }

  look() {
    if (!this.textTarget.contains(getSelection().anchorNode)) return
    this.remember()
    this.keys.forEach((key) => {
      const { command } = key.dataset
      if (TOGGLES.includes(command)) key.setAttribute("aria-pressed", document.queryCommandState(command))
    })
    const kind = document.queryCommandValue("formatBlock").toLowerCase()
    this.styleTarget.value = ["h2", "h3"].includes(kind) ? kind : "p"
    this.linkKeyTarget.toggleAttribute("data-on", Boolean(this.currentLink))
  }

  // Arrow keys move along the tools, so the Tab key passes them in one step.
  roam(event) {
    if (event.target.tagName === "SELECT" || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
    event.preventDefault()
    const { keys } = this
    const now = keys.indexOf(event.target)
    const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: keys.length - 1 }[event.key]
    const key = keys[(next + keys.length) % keys.length]
    keys.forEach((other) => (other.tabIndex = other === key || other.tagName === "SELECT" ? 0 : -1))
    key.focus()
  }

  // ---------- Links ----------

  get currentLink() {
    const node = this.range?.commonAncestorContainer
    return (node?.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.closest?.("a")
  }

  askLink() {
    this.remember()
    const open = this.linkTarget.hidden
    this.linkTarget.hidden = !open
    this.linkKeyTarget.setAttribute("aria-expanded", open)
    if (!open) return
    this.addressTarget.value = this.currentLink?.getAttribute("href") ?? ""
    this.addressTarget.focus()
  }

  linkKeys(event) {
    if (event.key === "Enter") {
      event.preventDefault()
      this.setLink()
    } else if (event.key === "Escape") {
      this.closeLink()
      this.textTarget.focus()
    }
  }

  setLink() {
    let address = this.addressTarget.value.trim()
    if (!address) return this.unlink()
    if (/^[^\s@/]+@[^\s@]+$/.test(address)) address = `mailto:${address}`
    else if (!/^(https?:|mailto:|\/)/i.test(address)) address = `https://${address}`
    this.selectLink()
    if (getSelection().isCollapsed) {
      const link = Object.assign(document.createElement("a"), { textContent: address.replace(/^(https?:\/\/|mailto:)/, "") })
      link.setAttribute("href", address)
      document.execCommand("insertHTML", false, link.outerHTML)
    } else {
      document.execCommand("createLink", false, address)
    }
    this.closeLink()
    this.changed()
  }

  unlink() {
    this.selectLink()
    document.execCommand("unlink")
    this.closeLink()
    this.changed()
  }

  selectLink() {
    this.textTarget.focus()
    getSelection().removeAllRanges()
    if (this.range) getSelection().addRange(this.range)
    if (this.currentLink && getSelection().isCollapsed) getSelection().selectAllChildren(this.currentLink)
  }

  closeLink() {
    this.linkTarget.hidden = true
    this.linkKeyTarget.setAttribute("aria-expanded", false)
  }

  // Text from other programs brings a lot of hidden formatting along, so only the words come in.
  paste(event) {
    event.preventDefault()
    const text = event.clipboardData.getData("text/plain")
    const parts = text.replace(/\r/g, "").split(/\n{2,}/)
    if (parts.length === 1 && !text.includes("\n")) return document.execCommand("insertText", false, text)
    const holder = document.createElement("div")
    parts.forEach((part) => {
      const paragraph = document.createElement("p")
      part.split("\n").forEach((line, index) => {
        if (index) paragraph.append(document.createElement("br"))
        paragraph.append(line)
      })
      holder.append(paragraph)
    })
    document.execCommand("insertHTML", false, holder.innerHTML)
  }
}
