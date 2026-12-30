import { AdditiveBlending, BackSide, BoxGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, PointLight, Scene, ShaderMaterial, SpotLight, Vector3, type Texture, type WebGLRenderer } from "three"
import type { Cone, Director } from "./director"
import { SLAT_COLOURS, SLAT_Y } from "./director"
import { NOISE } from "./post"

/** The room that polished things mirror: dark, with a long soft box overhead, two side strips and coloured light low down. Made here, no picture is loaded. */
export function studio(renderer: WebGLRenderer): Texture {
  const scene = new Scene()
  const add = (colour: Color, size: [number, number, number], at: [number, number, number], look?: boolean) => {
    const mesh = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color: colour, side: look ? BackSide : DoubleSide }))
    mesh.position.set(...at)
    if (!look) mesh.lookAt(0, 0, 0)
    scene.add(mesh)
  }
  add(new Color(0.03, 0.055, 0.065), [40, 30, 40], [0, 0, 0], true)
  add(new Color(9, 8.6, 8), [15, 2.2, 0.1], [0, 11, 9])
  add(new Color(3, 2.8, 2.6), [9, 1, 0.1], [-3, 4.5, 15])
  add(new Color(1.6, 3.6, 4.6), [1.2, 9, 0.1], [-16, 3, 4])
  add(new Color(4.6, 1.7, 2.4), [1.2, 9, 0.1], [16, 3, 4])
  for (const [i, c] of SLAT_COLOURS.entries()) add(new Color(...c).multiplyScalar(2.2), [4, 1.6, 0.1], [(i - 2) * 5, -5, -13])
  const generator = new PMREMGenerator(renderer)
  const { texture } = generator.fromScene(scene, 0.02)
  generator.dispose()
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return
    o.geometry.dispose()
    ;(o.material as MeshBasicMaterial).dispose()
  })
  return texture
}

const CONES = 5

/** Every lamp on the stage. The number of lamps never changes, so nothing has to be compiled during the game. */
export class Lights {
  readonly group = new Group()
  readonly key = new SpotLight(0xfff4e6, 1, 0, 0.62, 0.9, 0)
  /** The strong lamp behind the blind. Its light comes through the gaps and throws the slats' shadows on the floor. */
  readonly back = new SpotLight(0xffffff, 1, 0, 0.72, 0.6, 0)
  private readonly leaks: PointLight[]
  private readonly spots: { lamp: SpotLight; beam: Mesh<PlaneGeometry, ShaderMaterial> }[]
  private readonly rim = new SpotLight(0xffffff, 0, 0, 0.6, 1, 0)

  constructor() {
    this.key.position.set(-8, 14, 17)
    this.key.target.position.set(0.5, 2.6, 1)
    this.back.position.set(0, 6.6, -15)
    this.back.target.position.set(0, 0, 9)
    for (const [lamp, size] of [[this.key, 2048], [this.back, 1024]] as const) {
      lamp.castShadow = true
      lamp.shadow.mapSize.set(size, size)
      lamp.shadow.radius = lamp === this.key ? 5 : 3
      lamp.shadow.normalBias = 0.07
      lamp.shadow.bias = -0.0012
      lamp.shadow.camera.near = 4
      lamp.shadow.camera.far = 42
    }
    this.rim.position.set(9, 9, -6)
    this.rim.target.position.set(-2, 2, 4)
    this.leaks = [0, 2, 4].map((i) => {
      const lamp = new PointLight(0xffffff, 1, 24, 1.1)
      lamp.position.set((i - 2) * 1.6, SLAT_Y[i]!, -4)
      return lamp
    })
    const beam = new PlaneGeometry(2, 2)
    this.spots = Array.from({ length: CONES }, () => {
      const lamp = new SpotLight(0xffffff, 0, 0, 0.2, 1, 0)
      const mesh = new Mesh(beam, new ShaderMaterial({
        uniforms: { uFrom: { value: new Vector3() }, uTo: { value: new Vector3() }, uWide: { value: 1 }, uColour: { value: new Color() }, uPower: { value: 0 }, uTime: { value: 0 } },
        vertexShader: `uniform vec3 uFrom, uTo; uniform float uWide; varying vec2 vAt; varying vec3 vPos;
          void main(){ float k=position.y*.5+.5; vec3 axis=uTo-uFrom, p=mix(uFrom,uTo,k), side=normalize(cross(axis,cameraPosition-p));
          vPos=p+side*position.x*mix(.16,uWide,k); vAt=vec2(position.x,k); gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.); }`,
        fragmentShader: `uniform vec3 uColour; uniform float uPower, uTime; varying vec2 vAt; varying vec3 vPos; ${NOISE}
          void main(){ float a=1.-abs(vAt.x); a=a*a*(3.-2.*a); float smoke=.55+.45*noise(vPos.xy*.55+vec2(uTime*.12,-uTime*.05)+vPos.z)+.18*noise(vPos.xy*2.1-uTime*.1);
          gl_FragColor=vec4(uColour*a*mix(1.35,.18,pow(vAt.y,.7))*smoke*uPower,1.); }`,
        blending: AdditiveBlending, depthWrite: false, transparent: true, side: DoubleSide
      }))
      mesh.frustumCulled = false
      mesh.renderOrder = 5
      this.group.add(lamp, lamp.target, mesh)
      return { lamp, beam: mesh }
    })
    this.group.add(this.key, this.key.target, this.back, this.back.target, this.rim, this.rim.target, ...this.leaks)
  }

  setShadows(on: boolean): void {
    this.key.castShadow = this.back.castShadow = on
  }

  /** `extra` is the light on the player whose turn it is. */
  update(d: Director, extra: Cone | null): void {
    const { look } = d
    const open = d.slats.reduce((sum, s) => sum + Math.abs(Math.sin(s.tilt)) * s.live, 0) / 5
    this.key.intensity = 5.4 * look.key
    this.key.color.setRGB(1, 0.95 - look.alarm * 0.5, 0.88 - look.alarm * 0.5)
    this.back.color.setRGB(...d.tint).lerp(new Color(1, 0.97, 0.9), look.day)
    this.back.intensity = look.lamp * (4 + 7 * open)
    this.rim.color.setRGB(...d.tint)
    this.rim.intensity = 0.5 + look.lamp * 1.1
    this.leaks.forEach((lamp, i) => {
      const slat = [0, 2, 4][i]!
      const c = SLAT_COLOURS[slat]!
      if (look.alarm > 0.5) lamp.color.setRGB(1, 0.03, 0.015)
      else lamp.color.setRGB(...c).lerp(new Color(1, 1, 1), look.day)
      lamp.intensity = look.lamp * (3 + 9 * d.slats[slat]!.level) * d.slats[slat]!.live * (1 - look.calm * 0.85)
    })
    const cones = extra ? [extra, ...d.cones] : d.cones
    this.spots.forEach(({ lamp, beam }, i) => {
      const cone = cones[i]
      beam.visible = !!cone && cone.power > 0.005
      lamp.intensity = cone ? (cone.lamp?.strength ?? cone.power * 16) : 0
      if (!cone) return
      lamp.position.set(...(cone.lamp?.at ?? cone.from))
      lamp.target.position.set(...(cone.lamp?.aim ?? cone.to))
      lamp.color.setRGB(...(cone.lamp?.colour ?? cone.colour))
      lamp.angle = Math.atan2(cone.wide, lamp.position.distanceTo(lamp.target.position)) * 1.05
      const u = beam.material.uniforms
      u.uFrom!.value.set(...cone.from)
      u.uTo!.value.set(...cone.to)
      u.uColour!.value.setRGB(...cone.colour)
      u.uWide!.value = cone.wide
      u.uPower!.value = cone.power
      u.uTime!.value = d.time
    })
  }

  dispose(): void {
    this.key.dispose()
    this.back.dispose()
  }
}
