import "@hotwired/turbo-rails"
import "controllers"

// Phones from 2022 and 2023 don't know popovers yet. Their menus open and close with a class, see .menu.is-open.
if (!("popover" in HTMLElement.prototype)) {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[popovertarget]")
    const menu = button && document.getElementById(button.getAttribute("popovertarget"))
    const open = menu && button.getAttribute("popovertargetaction") !== "hide" && !menu.classList.contains("is-open")
    const inside = event.target.closest(".menu.is-open")
    if (inside && !button) return

    document.querySelectorAll(".menu.is-open").forEach((other) => other.classList.remove("is-open"))
    if (open) menu.classList.add("is-open")
  })
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") document.querySelectorAll(".menu.is-open").forEach((menu) => menu.classList.remove("is-open"))
  })
}
