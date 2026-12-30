import { BufferAttribute, BufferGeometry, Camera, DepthTexture, GLSL3, HalfFloatType, Mesh, NoBlending, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from "three"

export const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`

const HEAD = "in vec2 vUv; out vec4 o; uniform sampler2D uPicture;"

/** Only what is brighter than paint can be: the lamps glow, the slats do not. */
const BRIGHT = `${HEAD} uniform vec2 uPixel;
void main(){ vec3 c=vec3(0.); for(int x=0;x<2;x++) for(int y=0;y<2;y++) c+=min(texture(uPicture,vUv+(vec2(x,y)-.5)*uPixel*2.).rgb,vec3(9.)); c*=.25;
  float m=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(1.,1.9,m),1.); }`

/** Smears the bright parts away from the lamp: light shafts. Run twice, long steps then short ones. */
const RAYS = `${HEAD} uniform vec2 uSource; uniform float uStep, uFade;
void main(){ vec2 d=(vUv-uSource)*uStep; vec3 c=vec3(0.); float w=1.,sum=0.; vec2 p=vUv; for(int i=0;i<12;i++){ c+=texture(uPicture,p).rgb*w; sum+=w; w*=uFade; p-=d; } o=vec4(c/sum,1.); }`

const BLUR = `${HEAD} uniform vec2 uPixel; uniform float uUp;
void main(){ vec3 c; vec2 p=uPixel;
  if(uUp<.5){ c=texture(uPicture,vUv).rgb*4.; c+=texture(uPicture,vUv-p).rgb+texture(uPicture,vUv+p).rgb+texture(uPicture,vUv+vec2(p.x,-p.y)).rgb+texture(uPicture,vUv+vec2(-p.x,p.y)).rgb; o=vec4(c/8.,1.); }
  else { c=texture(uPicture,vUv+vec2(-p.x*2.,0.)).rgb+texture(uPicture,vUv+vec2(p.x*2.,0.)).rgb+texture(uPicture,vUv+vec2(0.,p.y*2.)).rgb+texture(uPicture,vUv+vec2(0.,-p.y*2.)).rgb;
    c+=2.*(texture(uPicture,vUv+vec2(-p.x,p.y)).rgb+texture(uPicture,vUv+p).rgb+texture(uPicture,vUv+vec2(p.x,-p.y)).rgb+texture(uPicture,vUv-p).rgb); o=vec4(c/12.,1.); } }`

const FINISH = `${HEAD} uniform sampler2D uRays, uGlowA, uGlowB, uDepth; uniform vec2 uSource, uSize, uBlind, uNearFar; uniform float uTime, uAspect, uLines, uFlash, uDay, uRayPower, uPunch, uGlowing, uBlindFar; uniform vec3 uFlashColour;
#include <tonemapping_pars_fragment>
${NOISE}
void main(){
  vec2 d=vUv-uSource, at=vUv-d*uPunch*.05; vec3 c;
  if(uPunch>.01){ c.r=texture(uPicture,at-d*uPunch*.006).r; c.g=texture(uPicture,at).g; c.b=texture(uPicture,at+d*uPunch*.006).b; } else c=texture(uPicture,at).rgb;
  float a=atan(d.y,d.x*uAspect), r=length(d*vec2(uAspect,1.));
  // What stands in front of the blind (players, coins, flying things) keeps its own light: no beams, speed lines or dark corners on it.
  float z=texture(uDepth,at).r, away=uNearFar.x*uNearFar.y/(uNearFar.y-z*(uNearFar.y-uNearFar.x)), front=1.-smoothstep(uBlindFar-3.6,uBlindFar-1.6,away);
  if(uGlowing>.5){
    // Smoke breaks the shafts up, so they read as beams and not as fog. They show around the blind and in the dark, not on top of lit paint.
    float smoke=.08+1.5*smoothstep(.25,.85,noise(vec2(a*21.,uTime*.16)))*(.5+.9*noise(vec2(a*57.,uTime*.25+9.)));
    vec2 k=abs(d)/uBlind; float room=mix(.04,1.,smoothstep(.80,1.12,max(k.x,k.y)))*(1.-.7*smoothstep(.03,.45,dot(c,vec3(.3,.5,.2))));
    room*=mix(.18,1.,1.-front+.45*smoothstep(.30,.08,vUv.y));
    c+=texture(uRays,at).rgb*uRayPower*smoke*.40*room*smoothstep(-.05,.30,r)+texture(uGlowA,at).rgb*.12+texture(uGlowB,at).rgb*.07;
  }
  if(uLines>.01){ float n=noise(vec2(a*26.,floor(uTime*14.)*7.)), streak=smoothstep(.70,.80,n)*smoothstep(.34,.80,r+n*.12)*(1.-front*.85*step(.2,vUv.y)); c=mix(c,vec3(.004,.012,.015),streak*uLines*.92); float n2=noise(vec2(a*38.+50.,floor(uTime*14.)*5.)); c+=uFlashColour*smoothstep(.82,.90,n2)*smoothstep(.42,.95,r)*uLines*1.5*(1.-front*.85*step(.2,vUv.y)); }
  c+=uFlashColour*uFlash*max(.10,1.35-1.9*r);
  c*=mix(1.-.55*smoothstep(.35,1.15,r),1.,max(uDay*.8,front*.8*step(.2,vUv.y)));
  // AgX rolls bright light off softly but greys the paint, so half of it is applied to brightness only, which keeps the hue.
  float m=max(max(c.r,c.g),max(c.b,1e-4)); vec3 film=AgXToneMapping(c), hue=c*(AgXToneMapping(vec3(m)).g/m);
  c=mix(film,hue,.72);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=max(vec3(0.),mix(vec3(l),c,mix(1.22,1.12,uDay))); c=pow(c,vec3(mix(1.16,.94,uDay)))*1.08;
  c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  o=vec4(clamp(c+(hash(vUv*uSize+fract(uTime)*61.)-.5)/160.,0.,1.),1.);
}`

export type FinishValues = { time: number; exposure: number; lines: number; flash: number; flashColour: [number, number, number]; day: number; rays: number; punch: number; blindFar: number; source: Vector2; blind: Vector2 }

/** Turns the drawn stage into the final picture: glow, light shafts, film curve, speed lines and flashes. */
export class Post {
  readonly picture: WebGLRenderTarget
  private readonly small: Record<"bright" | "rayA" | "rays" | "glowA" | "glowB" | "glowC" | "glowD", WebGLRenderTarget>
  private readonly passes: Record<"bright" | "rays" | "blur" | "finish", ShaderMaterial>
  private readonly triangle: Mesh
  private readonly camera = new Camera()

  constructor(private readonly renderer: WebGLRenderer) {
    this.picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(1, 1) })
    const make = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
    this.small = { bright: make(), rayA: make(), rays: make(), glowA: make(), glowB: make(), glowC: make(), glowD: make() }
    const pass = (fragmentShader: string, uniforms: Record<string, IUniform>) =>
      new ShaderMaterial({ glslVersion: GLSL3, uniforms: { uPicture: { value: null }, ...uniforms }, vertexShader: "out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }", fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false })
    const number = (value = 0) => ({ value })
    this.passes = {
      bright: pass(BRIGHT, { uPixel: { value: new Vector2() } }),
      rays: pass(RAYS, { uSource: { value: new Vector2() }, uStep: number(), uFade: number() }),
      blur: pass(BLUR, { uPixel: { value: new Vector2() }, uUp: number() }),
      finish: pass(FINISH, {
        uRays: { value: null }, uDepth: { value: null }, uNearFar: { value: new Vector2(0.5, 120) }, uBlindFar: number(18), uGlowA: { value: null }, uGlowB: { value: null }, uSource: { value: new Vector2() }, uSize: { value: new Vector2() }, uBlind: { value: new Vector2() }, uFlashColour: { value: new Vector3() },
        uTime: number(), uAspect: number(), uLines: number(), uFlash: number(), uDay: number(), uRayPower: number(), uPunch: number(), uGlowing: number(1), toneMappingExposure: number(1)
      })
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.triangle = new Mesh(geometry, this.passes.finish)
    this.triangle.frustumCulled = false
  }

  get rays(): Texture {
    return this.small.rays.texture
  }

  resize(width: number, height: number, samples: number): void {
    if (this.picture.samples !== samples) {
      this.picture.dispose()
      this.picture.samples = samples
    }
    this.picture.setSize(width, height)
    for (const [name, part] of [["bright", 4], ["rayA", 4], ["rays", 4], ["glowA", 8], ["glowB", 16], ["glowC", 32], ["glowD", 64]] as const)
      this.small[name].setSize(Math.max(1, Math.round(width / part)), Math.max(1, Math.round(height / part)))
  }

  render(v: FinishValues, glowing: boolean): void {
    const { small: t, picture } = this
    if (glowing) {
      this.run("bright", picture, t.bright, (u) => u.uPixel!.value.set(1 / t.bright.width, 1 / t.bright.height))
      const smear = (from: WebGLRenderTarget, to: WebGLRenderTarget, step: number, fade: number) =>
        this.run("rays", from, to, (u) => {
          u.uSource!.value.copy(v.source)
          u.uStep!.value = step
          u.uFade!.value = fade
        })
      smear(t.bright, t.rayA, 0.075, 0.93)
      smear(t.rayA, t.rays, 0.0068, 0.985)
      const soften = (from: WebGLRenderTarget, to: WebGLRenderTarget, up: 0 | 1) =>
        this.run("blur", from, to, (u) => {
          const k = up ? 0.5 : 0.75
          u.uPixel!.value.set(k / from.width, k / from.height)
          u.uUp!.value = up
        })
      soften(t.bright, t.glowA, 0)
      soften(t.glowA, t.glowB, 0)
      soften(t.glowB, t.glowC, 0)
      soften(t.glowC, t.glowD, 0)
      soften(t.glowD, t.glowC, 1)
      soften(t.glowC, t.glowB, 1)
    }
    this.run("finish", picture, null, (u) => {
      u.uRays!.value = t.rays.texture
      u.uGlowA!.value = t.glowA.texture
      u.uDepth!.value = picture.depthTexture
      u.uBlindFar!.value = v.blindFar
      u.uGlowB!.value = t.glowB.texture
      u.uSource!.value.copy(v.source)
      u.uBlind!.value.copy(v.blind)
      u.uSize!.value.set(picture.width, picture.height)
      u.uFlashColour!.value.set(...v.flashColour)
      u.uTime!.value = v.time
      u.uAspect!.value = picture.width / picture.height
      u.uLines!.value = v.lines
      u.uFlash!.value = v.flash
      u.uDay!.value = v.day
      u.uRayPower!.value = v.rays
      u.uPunch!.value = v.punch
      u.uGlowing!.value = glowing ? 1 : 0
      u.toneMappingExposure!.value = v.exposure
    })
  }

  dispose(): void {
    this.picture.depthTexture?.dispose()
    this.picture.dispose()
    Object.values(this.small).forEach((t) => t.dispose())
    Object.values(this.passes).forEach((p) => p.dispose())
    this.triangle.geometry.dispose()
  }

  private run(name: keyof Post["passes"], from: WebGLRenderTarget, to: WebGLRenderTarget | null, set: (u: ShaderMaterial["uniforms"]) => void): void {
    const pass = this.passes[name]
    pass.uniforms.uPicture!.value = from.texture
    set(pass.uniforms)
    this.triangle.material = pass
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.triangle, this.camera)
  }
}
