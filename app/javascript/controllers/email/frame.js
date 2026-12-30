// Emails are laid out for 600 pixels, with a little room around them.
const WIDTHS = { desktop: 660, mobile: 375 }

// Makes the frame as tall as the email in it. On a computer the email gets its real width, drawn smaller when there is
// less room, because a narrower frame would show the version for phones. Returns the scale.
export function fitFrame(frame, holder, size = "desktop") {
  const room = holder.clientWidth
  const width = size === "mobile" ? Math.min(WIDTHS.mobile, room) : Math.max(WIDTHS.desktop, Math.min(room, 720))
  const scale = Math.min(1, room / width)
  if (frame.style.width !== `${width}px`) frame.style.width = `${width}px`
  const height = frame.contentDocument?.body?.offsetHeight
  if (height) {
    frame.style.height = `${height}px`
    holder.style.height = `${Math.ceil(height * scale)}px`
  }
  frame.style.transform = scale < 1 ? `scale(${scale})` : ""
  frame.style.left = `${Math.max(0, (room - width * scale) / 2)}px`
  return scale
}
