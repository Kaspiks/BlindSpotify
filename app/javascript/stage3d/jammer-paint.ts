// The materials of the 3D Jammers: soft vinyl, cloth, and glossy parts. Their programs are shared by all Jammers.
import { Color, MeshPhysicalMaterial, type MeshPhysicalMaterialParameters, MeshStandardMaterial } from "three"
import type { JammerTraits } from "../controllers/fx/jammer.js"
import { heightOf } from "./jammer-shapes.js"

type Uniforms = Record<string, { value: unknown }>

const VINYL: MeshPhysicalMaterialParameters = { roughness: 0.5, clearcoat: 0.75, clearcoatRoughness: 0.2 }

// Light that soaks into soft vinyl and comes out at the edge. It follows the light on the toy, so it is dark in the dark.
const EDGE = `
  float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
  outgoingLight += totalDiffuse * edge * 0.6;
  #include <opaque_fragment>`

function vinyl(options: MeshPhysicalMaterialParameters, key: string, uniforms: Uniforms = {}, head = "", colour = "") {
  const material = new MeshPhysicalMaterial({ ...VINYL, ...options })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position;")
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAt;\n${head}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${colour}`)
      .replace("#include <opaque_fragment>", EDGE)
  }
  material.customProgramCacheKey = () => `jammer-${key}`
  return material
}

/** The body with its markings, or the hat of the mushroom. Drawn by the shader, so it is sharp at any size. */
export function skinMaterial({ body, colour, mark }: JammerTraits, cap = false) {
  const up = heightOf(body), of = (hex: string) => ({ value: new Color(hex) })
  return vinyl({}, "skin", {
    uBase: of(cap ? colour.b : colour.c), uDark: of(cap ? colour.bd : colour.k), uLight: of(cap ? colour.b : colour.l),
    uInk: of(cap ? colour.p : colour.b), uInkDark: of(colour.bd),
    uGround: { value: up(0) }, uTop: { value: up(body.t) }, uMark: { value: cap ? 6 : mark }, uCheek: { value: [Math.round(body.w * 0.6), body.m] }
  }, `
    uniform vec3 uBase, uDark, uLight, uInk, uInkDark; uniform float uGround, uTop; uniform int uMark; uniform vec2 uCheek;
    float inside(float d, float soft) { float w = max(fwidth(d), soft); return 1.0 - smoothstep(-w, w, d); }
    float oval(vec2 p, vec2 c, vec2 r, float soft) { return inside(length((p - c) / r) - 1.0, soft); }
    float star(vec2 p, float r) {
      const vec2 k1 = vec2(0.809016994, -0.587785252), k2 = vec2(-0.809016994, -0.587785252);
      p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2; p.x = abs(p.x); p.y -= r;
      vec2 ba = 0.48 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0); float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
      return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
    }`, `
    vec2 at = vec2(vAt.x + 100.0, uGround - vAt.y);
    float high = clamp(vAt.y / uTop, 0.0, 1.0);
    vec3 tint = mix(uDark, uBase, uMark == 6 ? smoothstep(108.0, 100.0, at.y) * 0.8 + 0.2 : 0.25 + 0.75 * smoothstep(0.0, 0.42, high));
    tint = mix(tint, uLight, 0.12 * smoothstep(0.6, 1.05, high));
    float front = smoothstep(0.0, 6.0, vAt.z);
    if (uMark == 1) tint = mix(tint, uLight, 0.8 * front * oval(at, vec2(100.0, 192.0), vec2(44.0, 42.0), 0.05));
    if (uMark == 2) {
      vec2 q = vAt.z > 0.0 ? at : vec2(200.0 - at.x + 9.0, at.y + 7.0);
      float s = oval(q, vec2(48.0, 172.0), vec2(11.0), 0.03) + oval(q, vec2(74.0, 188.0), vec2(8.0), 0.03) + oval(q, vec2(150.0, 172.0), vec2(13.0), 0.03) + oval(q, vec2(128.0, 190.0), vec2(8.0), 0.03) + oval(q, vec2(64.0, 62.0), vec2(9.0), 0.03);
      tint = mix(tint, uDark, 0.62 * min(s, 1.0));
    }
    if (uMark == 3) tint = mix(tint, uDark, 0.62 * max(inside(abs(at.y - 180.0) - 5.5, 0.4), inside(abs(at.y - 200.0) - 4.0, 0.4)));
    if (uMark == 4) tint = mix(tint, vec3(1.0, 0.13, 0.25), 0.62 * front * oval(vec2(abs(vAt.x), at.y), uCheek, vec2(13.0, 9.0), 0.24));
    if (uMark == 5) { float d = star(vec2(vAt.x, 183.0 - at.y), 19.0); tint = mix(tint, uInkDark, front * inside(d - 2.0, 0.3)); tint = mix(tint, uInk, front * inside(d, 0.3)); }
    if (uMark == 6) {
      vec2 q = vAt.z > 0.0 ? at : vec2(200.0 - at.x, at.y);
      float s = oval(q, vec2(56.0, 72.0), vec2(16.0, 13.0), 0.02) + oval(q, vec2(112.0, 55.0), vec2(19.0, 13.0), 0.02) + oval(q, vec2(160.0, 82.0), vec2(13.0, 13.0), 0.02) + oval(q, vec2(24.0, 92.0), vec2(7.0, 9.0), 0.02) + oval(q, vec2(104.0, 92.0), vec2(9.0, 7.0), 0.02);
      tint = mix(tint, uInk, min(s, 1.0));
    }
    diffuseColor.rgb = tint;`)
}

/** The printed cloth of a blindfold. uv.x goes once around, uv.y is the height on the cloth. */
export function clothMaterial({ colour, pattern }: JammerTraits, length: number) {
  const material = new MeshPhysicalMaterial({ roughness: 0.86, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new Color(colour.b).lerp(new Color("#ffffff"), 0.45) })
  const uniforms: Uniforms = { uBase: { value: new Color(colour.b) }, uDark: { value: new Color(colour.bd) }, uInk: { value: new Color(colour.p) }, uPattern: { value: pattern }, uCount: { value: Math.round(length / [1, 23, 27, 30, 1, 32][pattern]) } }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vCloth;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCloth = uv;")
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec2 vCloth; uniform vec3 uBase, uDark, uInk; uniform int uPattern; uniform float uCount;
      float cut(float d) { float w = fwidth(d); return 1.0 - smoothstep(-w, w, d); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      float along = vCloth.x * uCount, cell = fract(along), h = vCloth.y, ink = 0.0;
      if (uPattern == 1) ink = cut(length(vec2((cell - 0.5) * 23.0, h)) - 6.0);
      if (uPattern == 2) ink = cut(abs(cell - 0.5) * 27.0 - 6.2);
      if (uPattern == 3) { vec2 q = vec2((cell - 0.5) * 30.0, h); ink = q.x * q.y > 0.0 ? cut(abs(h) - 15.0) : 0.0; }
      if (uPattern == 4) ink = cut(abs(h) - 4.6);
      if (uPattern == 5) ink = cut(abs(h - (abs(cell - 0.5) * 4.0 - 1.0) * 8.0) - 4.4);
      vec3 tint = mix(uBase, uInk, ink);
      diffuseColor.rgb = mix(tint, uDark, 0.55 * smoothstep(13.4, 14.4, abs(h)));`)
    // A fine weave, only as light and shade
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      float weave = sin(vCloth.y * 5.0) * sin(vCloth.x * uCount * 170.0); diffuseColor.rgb *= 1.0 + 0.05 * weave * (1.0 - smoothstep(0.2, 1.2, fwidth(vCloth.y * 5.0)));`)
  }
  material.customProgramCacheKey = () => "jammer-cloth"
  return material
}

export type SharedPaint = ReturnType<typeof sharedPaint>

/** One of each for all Jammers together; the colours are in the shapes. */
export function sharedPaint() {
  return {
    vinyl: vinyl({ vertexColors: true }, "parts"),
    gloss: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 }),
    cloth: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    gold: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.12 })
  }
}
