import { Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Texture } from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"
import { SLAT_COLOURS, type Director } from "./director"
import { roundedBox } from "./geometry"
import type { Vec3 } from "./math"
import { NOISE } from "./post"

/** First, second and third place. */
export const PODIUMS = [{ x: 0, tall: 2.3 }, { x: -5.4, tall: 1.5 }, { x: 5.4, tall: 1.05 }] as const
export const PODIUM_Z = 3

const box = (size: Vec3, at: Vec3, radius: number) => roundedBox(...size, radius).translate(...at)

/** A tube between two points. */
function rod(from: Vec3, to: Vec3, radius: number): BufferGeometry {
  const a = new Vector3(...from), b = new Vector3(...to)
  const tube = new CylinderGeometry(radius, radius, a.distanceTo(b), 10, 1).rotateX(Math.PI / 2)
  return tube.applyMatrix4(new Matrix4().lookAt(a, b, new Vector3(0, 1, 0.01)).setPosition(a.add(b).multiplyScalar(0.5)))
}

/** The rig above the blind that the lamps hang from. */
function truss(): BufferGeometry {
  const parts: BufferGeometry[] = []
  const rails = [[11.6, 1.1], [11.6, 2.1], [12.5, 1.6]] as const
  for (const [y, z] of rails) parts.push(rod([-19, y, z], [19, y, z], 0.09))
  for (let i = 0; i < 26; i++) {
    const x = -19 + i * 1.5
    for (const [a, b] of [[0, 2], [2, 1], [1, 0]] as const) parts.push(rod([x, rails[a][0], rails[a][1]], [x + 0.75, rails[b][0], rails[b][1]], 0.045), rod([x + 0.75, rails[b][0], rails[b][1]], [x + 1.5, rails[a][0], rails[a][1]], 0.045))
  }
  return mergeGeometries(parts)
}

const FLOOR_PARS = `
varying vec3 vFloor; varying vec4 vMirror; uniform sampler2D uMirrored; uniform vec3 uSlat[5], uTint; uniform float uLive[5], uGap[5], uLamp, uDay, uAlarm, uReflect;
float floorSeam, floorWear, floorWet; ${NOISE}`

/** Everything on the stage that is not a slat, a player or a particle. */
export class StageSet {
  readonly group = new Group()
  readonly floor: Mesh<PlaneGeometry, MeshPhysicalMaterial>
  readonly floorUniforms = {
    uMirrored: { value: null as Texture | null }, uMirrorMatrix: { value: new Matrix4() }, uSlat: { value: SLAT_COLOURS.map((c) => new Color(...c)) }, uTint: { value: new Color() },
    uLive: { value: [1, 1, 1, 1, 1] }, uGap: { value: [0, 0, 0, 0, 0] }, uLamp: { value: 0 }, uDay: { value: 0 }, uAlarm: { value: 0 }, uReflect: { value: 1 }
  }
  private readonly lamp: Mesh<PlaneGeometry, ShaderMaterial>
  private readonly wall: Mesh<PlaneGeometry, ShaderMaterial>
  private readonly tubes: MeshBasicMaterial
  private readonly rings: MeshStandardMaterial
  private readonly drivers: InstancedMesh
  private readonly podiums: { group: Group; tall: number }[] = []
  private readonly cans: { can: Mesh; lens: Mesh<CylinderGeometry, MeshBasicMaterial> }[] = []

  constructor() {
    const black = new MeshPhysicalMaterial({ color: 0x101d20, metalness: 0.35, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.35 })
    const matt = new MeshStandardMaterial({ color: 0x1d2f34, roughness: 0.7 })
    const steel = new MeshStandardMaterial({ color: 0x56646a, metalness: 1, roughness: 0.36 })
    const solid = (geometry: BufferGeometry, material: Material) => {
      const mesh = new Mesh(geometry, material)
      mesh.castShadow = mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    }

    // The window frame.
    const bolts: BufferGeometry[] = []
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) bolts.push(new CylinderGeometry(0.075, 0.09, 0.07, 6).rotateX(Math.PI / 2).translate(side * 9.62, 0.8 + i * 1.45, 0.56))
    solid(mergeGeometries([
      box([19.9, 0.9, 1.3], [0, 8.66, -0.05], 0.13), box([20.4, 0.16, 1.6], [0, 9.16, -0.05], 0.06), box([20.2, 0.32, 1.6], [0, 0.08, -0.05], 0.08),
      ...[-1, 1].map((side) => box([0.95, 9, 1.1], [side * 9.38, 4.4, -0.05], 0.12))
    ]), black)
    solid(mergeGeometries(bolts), steel)
    solid(truss(), steel)
    // Pillars far back give the camera something to move past.
    const pillars: BufferGeometry[] = []
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) pillars.push(box([1, 28, 1], [side * (11.6 + i * 2.7), 13, -7 - i * 0.9], 0.12))
    solid(mergeGeometries(pillars), matt)

    // Lit tubes in the frame.
    this.tubes = new MeshBasicMaterial()
    for (const side of [-1, 1]) {
      const tube = new Mesh(roundedBox(0.13, 7.8, 0.1, 0.045), this.tubes)
      tube.position.set(side * 9.2, 4.3, 0.53)
      this.group.add(tube)
    }

    // Loudspeakers: boxes, cones that pump, and rims.
    const boxes: BufferGeometry[] = [], rims: BufferGeometry[] = [], corners: BufferGeometry[] = []
    const at: Vec3[] = []
    for (const side of [-1, 1]) for (const y of [2.27, 6.82]) {
      const x = side * 12.4
      boxes.push(box([2.8, 4.45, 1.9], [x, y, -2.3], 0.12))
      for (const dy of [-1.08, 1.08]) {
        at.push([x, y + dy, -1.13])
        rims.push(new TorusGeometry(0.93, 0.075, 10, 48).translate(x, y + dy, -1.12), new CylinderGeometry(0.98, 1.02, 0.22, 48, 1, true).rotateX(Math.PI / 2).translate(x, y + dy, -1.24))
      }
      for (const cx of [-1, 1]) for (const cy of [-1, 1]) corners.push(box([0.42, 0.42, 1.98], [x + cx * 1.24, y + cy * 2.06, -2.3], 0.1))
    }
    solid(mergeGeometries(boxes), matt)
    solid(mergeGeometries(corners), steel)
    this.rings = new MeshStandardMaterial({ color: 0x9aa6a8, metalness: 1, roughness: 0.25 })
    solid(mergeGeometries(rims), this.rings)
    const cone = new LatheGeometry([[0.001, 0.02], [0.2, 0], [0.32, -0.08], [0.36, -0.2], [0.76, 0.02], [0.82, 0.07], [0.9, 0.02]].map(([r, z]) => new Vector2(r, z)), 40).rotateX(Math.PI / 2)
    this.drivers = new InstancedMesh(mergeGeometries([cone, new SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.6).translate(0, 0, -0.1)]), new MeshStandardMaterial({ color: 0x162226, roughness: 0.5, side: DoubleSide }), at.length)
    this.drivers.userData.at = at
    this.group.add(this.drivers)

    // Lamp housings on the rig.
    for (let i = 0; i < 5; i++) {
      const can = new Mesh(mergeGeometries([new CylinderGeometry(0.3, 0.42, 0.95, 20), new TorusGeometry(0.42, 0.05, 8, 24).rotateX(Math.PI / 2).translate(0, -0.47, 0)]), black)
      const lens = new Mesh(new CylinderGeometry(0.36, 0.36, 0.04, 20), new MeshBasicMaterial())
      lens.position.y = -0.49
      can.add(lens)
      this.group.add(can)
      this.cans.push({ can, lens })
    }

    // The light itself, right behind the slats.
    this.lamp = new Mesh(new PlaneGeometry(20, 10.8), new ShaderMaterial({
      uniforms: { uSlat: this.floorUniforms.uSlat, uLive: this.floorUniforms.uLive, uLamp: this.floorUniforms.uLamp, uDay: this.floorUniforms.uDay, uAlarm: this.floorUniforms.uAlarm, uCalm: { value: 0 } },
      vertexShader: "varying vec3 vPos; void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader: `varying vec3 vPos; uniform vec3 uSlat[5]; uniform float uLive[5], uLamp, uDay, uAlarm, uCalm;
        vec3 bands(float y){ float k=clamp((7.2-y)/1.55,0.,4.); vec3 c=vec3(0.); float sum=0.; for(int i=0;i<5;i++){ float w=smoothstep(.75,.15,abs(k-float(i))); c+=uSlat[i]*uLive[i]*w; sum+=w; } c/=max(sum,.001); return c*c*1.05/(max(c.r,max(c.g,c.b))+.04); }
        void main(){ vec2 q=vPos.xy-vec2(0.,4.1); float edge=smoothstep(9.9,7.6,abs(q.x))*smoothstep(5.4,3.8,abs(q.y));
          float core=exp(-dot(q*vec2(.13,.24),q*vec2(.13,.24)));
          vec3 hot=mix(mix(bands(vPos.y),vec3(1.,.96,.9),.16*core*core)*(1.8+3.4*core),vec3(1.0,1.03,1.0)*(2.3+.6*core),uDay);
          hot=mix(hot,vec3(1.,.50,.10)*(.10+1.3*exp(-dot(q*vec2(.20,.30),q*vec2(.20,.30)))),uCalm);
          hot=mix(hot,vec3(3.,.05,.02)*(.6+core),uAlarm);
          gl_FragColor=vec4(hot*uLamp*edge*mix(.86+.14*sin(vPos.x*5.),1.,uDay),1.); }`
    }))
    this.lamp.position.set(0, 4.1, -1.75)
    this.group.add(this.lamp)

    // A heavy curtain far behind, lit by whatever gets past the frame.
    this.wall = new Mesh(new PlaneGeometry(110, 46), new ShaderMaterial({
      uniforms: { uTint: this.floorUniforms.uTint, uLamp: this.floorUniforms.uLamp, uDay: this.floorUniforms.uDay },
      vertexShader: "varying vec3 vPos; void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader: `varying vec3 vPos; uniform vec3 uTint; uniform float uLamp, uDay; ${NOISE}
        void main(){ float x=vPos.x+noise(vec2(vPos.x*.4,vPos.y*.06))*1.6; float fold=.5+.5*sin(x*2.6); fold=fold*fold*(.75+.5*noise(vec2(x*1.2,vPos.y*.12)));
          vec2 q=(vPos.xy-vec2(0.,5.))*vec2(.050,.085); float glow=exp(-dot(q,q));
          vec3 c=vec3(.007,.020,.025)*(.35+fold)+uTint*uLamp*glow*(.016+.07*fold)+vec3(.05,.058,.055)*uDay*min(uLamp,1.)*glow*(.4+fold); gl_FragColor=vec4(c,1.); }`
    }))
    this.wall.position.set(0, 14, -13)
    this.group.add(this.wall)

    for (const [i, { x, tall }] of PODIUMS.entries()) {
      const colour = new Color(...SLAT_COLOURS[[2, 3, 1][i]!]!)
      const group = new Group()
      const body = new Mesh(roundedBox(3.3, tall, 2.5, 0.1), black)
      body.position.y = tall / 2
      const top = new Mesh(roundedBox(3.42, 0.14, 2.62, 0.06), new MeshPhysicalMaterial({ color: colour, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }))
      top.position.y = tall - 0.03
      const band = new Mesh(roundedBox(3.36, 0.16, 2.56, 0.05), new MeshBasicMaterial({ color: colour.clone().multiplyScalar(2.1) }))
      band.position.y = tall - 0.24
      body.castShadow = body.receiveShadow = top.castShadow = top.receiveShadow = true
      group.add(body, top, band)
      group.position.set(x, 0, PODIUM_Z)
      this.group.add(group)
      this.podiums.push({ group, tall })
    }

    this.floor = new Mesh(new PlaneGeometry(90, 40), this.floorMaterial())
    this.floor.rotation.x = -Math.PI / 2
    this.floor.position.z = 7
    this.floor.receiveShadow = true
    this.group.add(this.floor)
  }

  update(d: Director, cones: readonly { from: Vec3; to: Vec3; colour: Vec3; power: number }[]): void {
    const { look } = d
    const u = this.floorUniforms
    u.uTint.value.setRGB(...d.tint)
    u.uLive.value = d.slats.map((s) => s.live * (0.55 + 0.75 * s.level))
    u.uGap.value = d.slats.map((s) => Math.abs(Math.sin(s.tilt)) + 0.05)
    u.uLamp.value = look.lamp
    u.uDay.value = look.day
    u.uAlarm.value = look.alarm
    this.lamp.material.uniforms.uCalm!.value = look.calm
    const glow = 1 + d.pulse * 2 + look.lamp * 0.9
    if (look.alarm > 0.5) this.tubes.color.setRGB(1, 0.07, 0.03)
    else this.tubes.color.setRGB(0.25 + d.tint[0] * 0.75, 0.25 + d.tint[1] * 0.75, 0.25 + d.tint[2] * 0.75)
    this.tubes.color.multiplyScalar(glow)
    this.rings.emissive.setRGB(...d.tint)
    this.rings.emissiveIntensity = d.slats[2]!.level * 0.35
    const m = new Matrix4()
    ;(this.drivers.userData.at as Vec3[]).forEach(([x, y, z], i) => {
      const push = d.slats[i % 4 < 2 ? 2 : 0]!.level * 0.16
      this.drivers.setMatrixAt(i, m.makeTranslation(x, y, z + push))
    })
    this.drivers.instanceMatrix.needsUpdate = true
    this.cans.forEach(({ can, lens }, i) => {
      const cone = cones[i]
      can.visible = !!cone
      if (!cone) return
      can.position.set(cone.from[0], cone.from[1] + 0.35, cone.from[2])
      can.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), new Vector3(...cone.to).sub(new Vector3(...cone.from)).normalize())
      lens.material.color.setRGB(...cone.colour).multiplyScalar(6 * cone.power + 0.5)
    })
    this.podiums.forEach(({ group, tall }, i) => {
      group.visible = d.podiums[i]! > 0.01 && look.podium > 0.01
      group.position.y = (d.podiums[i]! - 1) * (tall + 0.2)
    })
  }

  private floorMaterial(): MeshPhysicalMaterial {
    const material = new MeshPhysicalMaterial({ color: 0x0b1518, roughness: 0.5, envMapIntensity: 0.12 })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.floorUniforms)
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vFloor; varying vec4 vMirror; uniform mat4 uMirrorMatrix;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvec4 floorAt=modelMatrix*vec4(position,1.); vFloor=floorAt.xyz; vMirror=uMirrorMatrix*floorAt;")
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${FLOOR_PARS}`)
        .replace("#include <color_fragment>", `
          vec2 plank=vec2(vFloor.x/2.4,vFloor.z/3.6+floor(vFloor.x/2.4)*.37), f=abs(fract(plank)-.5);
          floorSeam=max(smoothstep(.5-.012-fwidth(plank.x),.5-.004,f.x),smoothstep(.5-.010-fwidth(plank.y),.5-.003,f.y));
          floorWear=noise(vFloor.xz*vec2(.9,2.6))*.6+noise(vFloor.xz*9.)*.4;
          floorWet=smoothstep(.35,.62,noise(vFloor.xz*.42+3.)*.7+noise(vFloor.xz*1.3)*.3);
          diffuseColor.rgb*=(.5+.9*floorWear)*mix(1.,.55,floorWet)*(1.-floorSeam*.85);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.62+.25*floorWear,.42,floorWet);")
        .replace("#include <opaque_fragment>", `
          vec3 toEye=normalize(cameraPosition-vFloor); float fresnel=.09+.91*pow(1.-max(toEye.y,0.),4.);
          vec2 wob=(vec2(noise(vFloor.xz*3.),noise(vFloor.xz*3.+9.))-.5)*mix(.014,.004,floorWet), s=vMirror.xy/vMirror.w+wob;
          float spread=mix(.006+.020*floorWear,.0022,floorWet); vec3 seen=vec3(0.);
          for(int i=-3;i<=3;i++) seen+=min(texture2D(uMirrored,s+vec2(float(i*i-4)*spread*.22,float(i)*spread)).rgb,vec3(4.))*(1.-abs(float(i))*.2);
          outgoingLight+=seen/4.6*fresnel*mix(.85-.3*floorWear,1.45,floorWet)*(1.-floorSeam*.8)*uReflect;
          float across=exp(-pow(abs(vFloor.x)/9.5,4.));
          for(int i=0;i<5;i++){ float reach=1.4+float(4-i)*1.9, z=vFloor.z-reach*.8; outgoingLight+=mix(uSlat[i],vec3(1.,.96,.9),uDay)*uLive[i]*uGap[i]*across*exp(-z*z/(1.6+reach*1.3))*step(0.,vFloor.z+.8)*.030*uLamp*(.6+.8*floorWear)*(1.-uAlarm)*(1.-floorSeam*.8); }
          #include <opaque_fragment>`)
    }
    return material
  }
}
