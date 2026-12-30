// Emails are 600 pixels wide, so twice that is sharp on every screen.
const WIDTH = 1200
const KEEP = ["image/png", "image/jpeg"]

// Makes a photo small enough for an email. Drawing it again also removes the place and time that phones store in it,
// and turns formats that email programs cannot show into ones they can. Moving GIFs stay as they are.
export async function shrinkPicture(file) {
  if (file.type === "image/gif") return file
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file
  const scale = Math.min(1, WIDTH / bitmap.width)
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  // Only photos become JPEG: a PNG or WebP may have see-through parts.
  const type = KEEP.includes(file.type) ? file.type : file.type === "image/webp" ? "image/png" : "image/jpeg"
  const blob = await new Promise((done) => canvas.toBlob(done, type, 0.86))
  return blob ? new File([blob], type === "image/png" ? "picture.png" : "picture.jpg", { type }) : file
}
