// Still pictures of the 3D Jammers, for phones, menus and lists where nothing 3D is running.
import { DirectionalLight, HemisphereLight, type Group, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, WebGLRenderer } from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { type JammerMood, jammerSeed } from "../controllers/fx/jammer.js"
import { createJammer } from "./jammer.js"

const pictures = new Map<string, Promise<string>>()
let studio: ReturnType<typeof openStudio> | undefined
let queue: Promise<unknown> = Promise.resolve()

/**
 * A picture (blob URL) of a player's character with a transparent background, `size` pixels square.
 * It fills the same square as the flat drawing, feet on the bottom edge. Made once per name, mood and size.
 * Rejects when the device cannot draw it: then keep the drawing.
 */
export function jammerImage(seed: string | number, mood: JammerMood = "idle", size = 256): Promise<string> {
  const key = `${jammerSeed(seed)}|${mood}|${size}`
  let picture = pictures.get(key)
  if (!picture) {
    // One at a time with a pause between, so that a long list does not block the page.
    picture = queue.then(() => new Promise((next) => setTimeout(next, 0))).then(() => (studio ??= openStudio()).take(seed, mood, size))
    queue = picture.catch(() => undefined)
    picture.catch(() => pictures.delete(key))
    pictures.set(key, picture)
  }
  return picture
}

function openStudio() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" })
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene(), room = new RoomEnvironment(), pmrem = new PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.04).texture; scene.environmentIntensity = 0.34
  room.dispose(); pmrem.dispose()
  studioLights(scene)

  // The square of the drawing: 240 units wide, the ground just above its bottom edge.
  const box = 246 / 180, distance = 7.5, camera = new PerspectiveCamera((Math.atan(box / 2 / distance) * 360) / Math.PI, 1, 1, 20)
  camera.position.set(0, box / 2 + 0.62, distance); camera.lookAt(0, box / 2 - 0.045, 0)

  return {
    async take(seed: string | number, mood: JammerMood, size: number) {
      if (renderer.getContext().isContextLost()) throw new Error("No 3D drawing now")
      const jammer = createJammer(seed, { still: true })
      try {
        jammer.setMood(mood); jammer.update(5); jammer.update(0)
        pose(jammer.group)
        // Room for the crown
        if (mood === "winner") jammer.group.scale.setScalar(0.92)
        scene.add(jammer.group)
        renderer.setPixelRatio(1); renderer.setSize(size, size, false)
        renderer.render(scene, camera)
        const blob = await new Promise<Blob | null>((done) => renderer.domElement.toBlob(done))
        if (!blob) throw new Error("No picture")
        return URL.createObjectURL(blob)
      } finally { jammer.dispose() }
    }
  }
}

/** Slightly to the side, so that the toy shows its depth and the knot. */
export const pose = (group: Group) => { group.rotation.y = -0.2 }

export function studioLights(scene: Scene) {
  const key = new DirectionalLight("#fff6ea", 2.6), rim = new DirectionalLight("#bfe4ff", 2.2), warm = new DirectionalLight("#ffd9b0", 0.9)
  key.position.set(-2.2, 3.4, 4); rim.position.set(2.6, 2.4, -3); warm.position.set(3, 0.6, 2.4)
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.012
  Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 1.1, bottom: -0.9, near: 1, far: 9 })
  key.target.position.y = 0.45
  scene.add(key, key.target, rim, warm, new HemisphereLight("#eaf6ff", "#3a4a50", 0.3))
}
