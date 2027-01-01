import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { Cover } from "./Cover"

const html = (url?: string | null) => renderToStaticMarkup(createElement(Cover, { url, seed: "song" }))

it("waits for a picture behind the drawn blind", () => {
  expect(html("/cover.jpg")).toContain('data-loading="true"')
  expect(html("/cover.jpg")).toContain("<img")
  expect(html("/cover.jpg")).toContain("cover-slats")
})

it("waits for nothing when there is no picture", () => {
  for (const url of [null, undefined, ""]) {
    expect(html(url)).not.toContain("data-loading")
    expect(html(url)).not.toContain("<img")
  }
})
