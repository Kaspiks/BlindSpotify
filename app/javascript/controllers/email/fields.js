// Between a block ({ title: "…", tone: "bass" }) and the fields that edit it ([data-field="title"]).

let rounds = 0

export function fillFields(root, block) {
  const round = (rounds += 1)
  root.querySelectorAll("[data-field]").forEach((field) => {
    const value = block[field.dataset.field]
    if (field.type === "radio") {
      field.name = `${field.dataset.field}-${round}`
      field.checked = field.value === String(value)
    } else if (field.type === "checkbox") {
      field.checked = Boolean(value)
    } else if (field.isContentEditable || field.hasAttribute("contenteditable")) {
      if (field.innerHTML !== value) field.innerHTML = value ?? ""
    } else if (field !== document.activeElement) {
      field.value = value ?? ""
    }
    showOutput(root, field)
  })

  // Labels and hints belong to fields that are cloned, so their ids are made here.
  root.querySelectorAll("label[data-for]").forEach((label) => {
    const field = root.querySelector(`[data-field="${label.dataset.for}"]`)
    if (!field) return
    field.id = `block-${label.dataset.for}`
    label.htmlFor = field.id
    const hint = label.parentElement.querySelector("[data-hint]")
    if (hint) {
      hint.id = `${field.id}-hint`
      field.setAttribute("aria-describedby", hint.id)
    }
  })

  root.querySelectorAll("[data-picture]").forEach((picture) => {
    const image = picture.querySelector("img")
    image.hidden = !block.src
    if (block.src) image.src = block.src
    const remove = picture.querySelector("[data-remove-picture]")
    if (remove) remove.hidden = !block.src
  })
}

export function readField(field) {
  showOutput(field.closest("[data-email-editor-target]"), field)
  if (field.type === "checkbox") return field.checked
  if (field.type === "range") return Number(field.value)
  if (field.hasAttribute("contenteditable")) return field.innerHTML
  return field.value
}

function showOutput(root, field) {
  const output = field.type === "range" && root?.querySelector(`[data-output="${field.dataset.field}"]`)
  if (output) output.textContent = `${field.value}${output.dataset.unit}`
}
