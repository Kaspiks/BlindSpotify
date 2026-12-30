import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, MeshPhysicalMaterial, Points, Quaternion, ShaderMaterial, Vector3, type Texture } from "three"
import type { Director } from "./director"
import { roundedBox } from "./geometry"

const MOST = 220
const DUST = 260

/** Small flying things: slat confetti, glowing sparks and dust in the beams. */
export class Bits {
  readonly confetti = new InstancedMesh(roundedBox(2, 0.42, 0.1, 0.045, { bend: 2 }), new MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 }), MOST)
  readonly sparks = new InstancedMesh(roundedBox(2, 0.26, 0.26, 0.12, { bend: 2 }), new MeshBasicMaterial(), MOST)
  readonly dust: Points<BufferGeometry, ShaderMaterial>

  constructor(rays: Texture) {
    this.confetti.castShadow = true
    this.confetti.frustumCulled = this.sparks.frustumCulled = false
    const seeds = new BufferGeometry()
    seeds.setAttribute("position", new BufferAttribute(Float32Array.from({ length: DUST * 3 }, () => Math.random()), 3))
    seeds.setAttribute("aSeed", new BufferAttribute(Float32Array.from({ length: DUST }, () => Math.random()), 1))
    this.dust = new Points(seeds, new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uTall: { value: 720 }, uRays: { value: rays } },
      vertexShader: `attribute float aSeed; uniform float uTime, uTall; varying float vA; varying vec2 vS;
        void main(){ vec3 p=vec3((position.x-.5)*24.,mod(position.y*10.+uTime*(.05+.09*aSeed),10.),position.z*11.-1.); p.x+=sin(uTime*.21+aSeed*40.)*.7; p.z+=cos(uTime*.17+position.x*40.)*.5;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_PointSize=clamp(uTall*(.008+.018*aSeed*aSeed)/max(gl_Position.w*.14,.3),1.5,uTall*.022);
        vA=(.35+.65*aSeed)*clamp(gl_Position.w/4.,0.,1.)*(.6+.4*sin(uTime*.9+position.x*90.)); vS=gl_Position.xy/gl_Position.w*.5+.5; }`,
      fragmentShader: `varying float vA; varying vec2 vS; uniform sampler2D uRays;
        void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; vec3 l=texture2D(uRays,vS).rgb; gl_FragColor=vec4((l*2.+dot(l,vec3(.4)))*vA*pow(1.-d,1.5),1.); }`,
      blending: AdditiveBlending, depthWrite: false, transparent: true
    }))
    this.dust.frustumCulled = false
    this.dust.renderOrder = 6
  }

  update(d: Director, tall: number): void {
    const m = new Matrix4(), turn = new Quaternion(), axis = new Vector3(), at = new Vector3(), size = new Vector3(), colour = new Color()
    let solid = 0, hot = 0
    for (const b of d.bits) {
      const left = 1 - b.age / b.life
      const s = b.size * Math.min(1, left * 6) * (b.hot ? 0.6 + left : 1)
      m.compose(at.set(b.x, b.y, b.z), turn.setFromAxisAngle(axis.set(b.ax, b.ay, b.az || 0.01).normalize(), b.turn), size.setScalar(s))
      const mesh = b.hot ? this.sparks : this.confetti
      const i = b.hot ? hot++ : solid++
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, colour.setRGB(...b.colour).multiplyScalar(b.hot ? (0.55 + left) * 3.4 : 1))
    }
    this.confetti.count = solid
    this.sparks.count = hot
    for (const mesh of [this.confetti, this.sparks]) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    this.dust.material.uniforms.uTime!.value = d.time
    this.dust.material.uniforms.uTall!.value = tall
  }
}
