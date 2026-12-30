import { CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RGBADepthPacking, Vector4, type BufferGeometry, type Material, type Texture, type WebGLProgramParametersWithUniforms } from "three"
import type { SlatPose } from "./director"
import { roundedBox } from "./geometry"
import type { Vec3 } from "./math"
import { NOISE } from "./post"

export const SLAT = { wide: 17, tall: 1.45, deep: 0.3 }
const SHEET = { wide: 2048, tall: 176 }
/** The level lights: 14 cells set into the right half. */
const CELLS = { from: 1.35, step: 0.42, count: 14, lean: 0.19 }

/** Bends the slat between its two ends, which stay where the bolts are. The shadow needs the same bend. */
const BEND = `
uniform vec4 uBend; // how far, waves, phase, twist
float slatHold(float x){ return 1.-pow(abs(x)/8.5,6.); }
vec3 slatBend(vec3 p){ float w=p.x*uBend.y+uBend.z, h=slatHold(p.x); p.z+=sin(w)*uBend.x*h; float t=sin(w*.6+1.3)*uBend.w*h, c=cos(t), s=sin(t); p.yz=mat2(c,s,-s,c)*p.yz; return p; }
vec3 slatTurn(vec3 p, vec3 n){ float w=p.x*uBend.y+uBend.z, h=slatHold(p.x); n.x-=cos(w)*uBend.y*uBend.x*h*n.z; float t=sin(w*.6+1.3)*uBend.w*h, c=cos(t), s=sin(t); n.yz=mat2(c,s,-s,c)*n.yz; return normalize(n); }`

/** What is cut into the front of a slat. Red: height. Green: the painted name. Blue: the level lights. */
function sheet(label: string | undefined): Texture {
  const canvas = document.createElement("canvas")
  canvas.width = SHEET.wide
  canvas.height = SHEET.tall
  const pen = canvas.getContext("2d")!
  const px = SHEET.wide / SLAT.wide, x0 = SHEET.wide / 2, y0 = SHEET.tall / 2
  pen.fillStyle = "rgb(255,0,0)"
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = "rgb(70,0,0)"
  for (const side of [-1, 1]) pen.fillRect(x0 + side * 7.72 * px - 2.5, 0, 5, canvas.height)
  for (let i = 0; i < CELLS.count; i++) {
    const x = x0 + (CELLS.from + (i + 0.12) * CELLS.step) * px, wide = 0.76 * CELLS.step * px, tall = 0.33 * px, lean = CELLS.lean * 0.33 * px
    pen.fillStyle = "rgb(60,0,255)"
    pen.beginPath()
    pen.moveTo(x + lean, y0 - tall)
    pen.lineTo(x + wide + lean, y0 - tall)
    pen.lineTo(x + wide - lean, y0 + tall)
    pen.lineTo(x - lean, y0 + tall)
    pen.fill()
  }
  if (label) {
    pen.fillStyle = "rgb(40,255,0)"
    pen.font = "900 expanded 122px Anybody, 'Arial Black', sans-serif"
    pen.translate(x0 - 7.42 * px, y0 + 43)
    pen.scale(Math.min(1, (6.7 * px) / pen.measureText(label).width), 1)
    pen.fillText(label, 0, 0)
  }
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

type Shared = { slat: BufferGeometry; bolt: BufferGeometry; slot: BufferGeometry; pin: BufferGeometry; chrome: Material; dark: Material; steel: Material }

export function sharedSlatParts(): Shared {
  return {
    slat: roundedBox(SLAT.wide, SLAT.tall, SLAT.deep, 0.1, { along: 56, bow: 0.13, bend: 5 }),
    bolt: new CylinderGeometry(0.11, 0.135, 0.08, 24).rotateX(Math.PI / 2),
    slot: roundedBox(0.17, 0.035, 0.03, 0.008),
    pin: roundedBox(0.7, 0.3, 0.3, 0.06),
    chrome: new MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.28 }),
    dark: new MeshStandardMaterial({ color: 0x05090a, roughness: 0.9 }),
    steel: new MeshStandardMaterial({ color: 0x5c676a, metalness: 1, roughness: 0.32 })
  }
}

/** One slat: painted metal under clear lacquer, its name cut in, bolts, and a row of level lights. */
export class Slat {
  readonly group = new Group()
  private readonly material: MeshPhysicalMaterial
  private readonly depth: MeshDepthMaterial
  private readonly uniforms = { uBend: { value: new Vector4() }, uDead: { value: 0 }, uLevel: { value: 0 }, uHot: { value: 0 }, uPaint: { value: new Color() }, uAlarm: { value: 0 } }
  private readonly paint: Color
  private readonly bolts: InstancedMesh[] = []

  constructor(private readonly index: number, colour: Vec3, parts: Shared) {
    this.paint = new Color(...colour)
    this.uniforms.uPaint.value.copy(this.paint)
    this.material = new MeshPhysicalMaterial({ color: this.paint, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07, bumpMap: sheet(undefined), bumpScale: 2.2 })
    this.material.onBeforeCompile = (shader) => this.patch(shader)
    this.depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
    this.depth.onBeforeCompile = (shader) => {
      shader.uniforms.uBend = this.uniforms.uBend
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${BEND}`).replace("#include <begin_vertex>", "vec3 transformed=slatBend(position);")
    }
    const mesh = new Mesh(parts.slat, this.material)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.customDepthMaterial = this.depth
    this.group.add(mesh)

    for (const [geometry, material, z] of [[parts.bolt, parts.chrome, 0.25], [parts.slot, parts.dark, 0.285]] as const) {
      const four = new InstancedMesh(geometry, material, 4)
      for (let i = 0; i < 4; i++) four.setMatrixAt(i, new Matrix4().makeRotationZ(0.5 + i * 1.3 + index).setPosition(i % 2 ? 8.08 : -8.08, i < 2 ? 0.38 : -0.38, z))
      this.bolts.push(four)
      this.group.add(four)
    }
    for (const side of [-1, 1]) {
      const pin = new Mesh(parts.pin, parts.steel)
      pin.position.x = side * 8.75
      this.group.add(pin)
    }
  }

  setLabel(label: string | undefined): void {
    this.material.bumpMap?.dispose()
    this.material.bumpMap = sheet(label)
  }

  update(pose: SlatPose, time: number, alarm: number): void {
    this.group.position.set(0, pose.y, pose.push)
    this.group.rotation.set(pose.tilt, 0, pose.roll)
    const u = this.uniforms
    u.uBend.value.set(pose.buckle, 0.62 + this.index * 0.09, time * (3.2 + this.index * 0.6) + this.index * 2, pose.buckle * 1.3)
    u.uDead.value = pose.dead
    u.uLevel.value = pose.level
    u.uHot.value = pose.glow
    u.uAlarm.value = alarm
    this.material.clearcoat = 1 - pose.dead * 0.85
  }

  dispose(): void {
    this.material.bumpMap?.dispose()
    this.material.dispose()
    this.depth.dispose()
    this.bolts.forEach((b) => b.dispose())
  }

  private patch(shader: WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms)
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BEND}\nvarying vec3 vSlat;`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal=slatTurn(position,normal);")
      .replace("#include <begin_vertex>", "vec3 transformed=slatBend(position); vSlat=position;")
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}\nvarying vec3 vSlat; uniform vec3 uPaint; uniform float uDead, uLevel, uHot, uAlarm; float slatInk, slatCell, slatWear;`)
      .replace("#include <color_fragment>", `
        vec3 cut=vSlat.z>0. ? texture2D(bumpMap,vBumpMapUv).rgb : vec3(1.,0.,0.);
        slatInk=cut.g; slatCell=cut.b; slatWear=noise(vec2(vSlat.x*1.1,vSlat.y*34.))*.55+noise(vSlat.xy*6.)*.45;
        vec3 metal=vec3(.045,.055,.060)*(.55+.9*slatWear);
        diffuseColor.rgb=mix(uPaint*(.92+.08*slatWear),metal,uDead);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.05,.02,.015)+vec3(.02,0.,0.),uAlarm*.88);
        diffuseColor.rgb*=mix(1.,.30,(1.-cut.r)*(1.-slatInk)*(1.-slatCell));
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.004,.013,.016),vec3(.36,.40,.41),uDead),slatInk);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004,.010,.012),slatCell);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness*(.85+.3*slatWear),.75,max(slatInk,slatCell*.6)); roughnessFactor=mix(roughnessFactor,.48+.2*slatWear,uDead);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=uDead*.7*(1.-slatInk);")
      .replace("#include <emissivemap_fragment>", `
        float cell=floor((vSlat.x-${CELLS.from}-vSlat.y*${CELLS.lean})/${CELLS.step});
        float lit=smoothstep(0.,.6,uLevel*${CELLS.count}.-cell)*(1.-uDead);
        totalEmissiveRadiance+=mix(uPaint,vec3(1.),.40+.45*step(11.,cell))*slatCell*lit*(1.7+1.4*uHot);
        totalEmissiveRadiance+=uPaint*uHot*(.10+.30*uLevel)*(1.-slatInk)*(1.-uDead);`)
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-.92*max(slatInk,slatCell*.5); material.specularColor*=1.-.8*slatInk; material.specularF90*=1.-.8*slatInk;")
  }
}
