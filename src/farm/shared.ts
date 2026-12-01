import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/* ============================================================
   Estado de ambiente "vivo" (mutado a cada frame pelo Environment)
   Todos os componentes leem daqui — sem re-render do React.
   ============================================================ */
export type Cat = "calm" | "hot" | "rain" | "storm" | "night" | "snow" | "fog";

export const env = {
  daylight: 1,
  dark: 0, // 1 - daylight
  wet: 0, // chuva 0..1
  storm: 0,
  snow: 0,
  fog: 0,
  wind: 0.25,
  cloud: 0.2,
  flash: 0,
  cat: "calm" as Cat,
  quality: 1,
};

export const windU = {
  uTime: { value: 0 },
  uWind: { value: 0.25 },
  uGrow: { value: 0 },
};
export const terrainU = {
  uSnow: { value: 0 },
  uWet: { value: 0 },
};

/** Aplica balanço de vento (e crescimento inicial) no vertex shader — custo zero de CPU. */
export function windify<T extends THREE.Material>(mat: T, stiff = 1, grow = false): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windU.uTime;
    shader.uniforms.uWind = windU.uWind;
    shader.uniforms.uGrow = windU.uGrow;
    shader.uniforms.uStiff = { value: stiff };
    shader.uniforms.uGrowOn = { value: grow ? 1 : 0 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uTime; uniform float uWind; uniform float uGrow; uniform float uStiff; uniform float uGrowOn;`
      )
      .replace(
        "#include <project_vertex>",
        `
vec4 mvPosition = vec4( transformed, 1.0 );
vec3 iPos = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  iPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#endif
float hgt = max(mvPosition.y - iPos.y, 0.0);
float ph = iPos.x * 0.35 + iPos.z * 0.27;
float gust = sin(uTime * 1.6 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.4;
float amp = (0.035 + uWind * 0.24) * uStiff;
float kk = hgt * hgt * 0.35;
mvPosition.x += (gust * amp + uWind * 0.1 * uStiff) * kk;
mvPosition.z += sin(uTime * 1.3 + ph * 0.8) * amp * 0.5 * kk;
if (uGrowOn > 0.5) {
  float gr = clamp(uGrow * 1.8 - (iPos.x + 40.0) / 80.0 * 0.8 - (iPos.z + 20.0) / 40.0 * 0.2, 0.0, 1.0);
  gr = gr * gr * (3.0 - 2.0 * gr);
  vec3 rel = mvPosition.xyz - iPos;
  rel.xz *= mix(0.15, 1.0, gr);
  rel.y *= gr;
  mvPosition.xyz = iPos + rel;
}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`
      );
  };
  mat.customProgramCacheKey = () => "windify";
  return mat;
}

/** Terreno: neve e umidade (escurece) via uniforms. */
export function terrainify<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = terrainU.uSnow;
    shader.uniforms.uWet = terrainU.uWet;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSnow; uniform float uWet;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
diffuseColor.rgb *= (1.0 - uWet * 0.28);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98), uSnow * 0.88);`
      );
  };
  mat.customProgramCacheKey = () => "terrainify";
  return mat;
}

/* ============================================================
   Caches de geometria / material (JSX enxuto, menos memória)
   ============================================================ */
const gcache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = gcache.get(key);
  if (!g) {
    g = make();
    gcache.set(key, g);
  }
  return g;
};
export const box = (w: number, h: number, d: number) =>
  cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
export const sph = (r: number, w = 8, h = 6) =>
  cached(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
export const cyl = (rt: number, rb: number, h: number, seg = 8) =>
  cached(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
export const cone = (r: number, h: number, seg = 8) =>
  cached(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));

const mcache = new Map<string, THREE.MeshStandardMaterial>();
export const mat = (color: string, rough = 0.85) => {
  const k = color + rough;
  let m = mcache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
    mcache.set(k, m);
  }
  return m;
};
export const metal = (color: string) => {
  const k = "m" + color;
  let m = mcache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.6 });
    mcache.set(k, m);
  }
  return m;
};
export const glass = new THREE.MeshStandardMaterial({
  color: "#a9d6e8",
  roughness: 0.1,
  metalness: 0.2,
  transparent: true,
  opacity: 0.35,
});
/** janelas acesas à noite */
export const windowMat = new THREE.MeshStandardMaterial({
  color: "#6a7f8c",
  roughness: 0.2,
  metalness: 0.2,
  emissive: new THREE.Color("#ffc46b"),
  emissiveIntensity: 0,
});

/* ============================================================
   Utilidades
   ============================================================ */
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lerpAngle(a: number, b: number, t: number) {
  const d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + d * t;
}

/* ============================================================
   Construtores de geometria procedural (plantas)
   ============================================================ */
type Col = THREE.ColorRepresentation;

export function paint(g: THREE.BufferGeometry, c0: Col, c1?: Col, y0 = 0, y1 = 1) {
  const a = new THREE.Color(c0);
  const b = new THREE.Color(c1 ?? c0);
  const pos = g.attributes.position;
  const arr = new Float32Array(pos.count * 3);
  const t = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const k = clamp((pos.getY(i) - y0) / (y1 - y0 || 1));
    t.copy(a).lerp(b, k);
    arr[i * 3] = t.r;
    arr[i * 3 + 1] = t.g;
    arr[i * 3 + 2] = t.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

export function place(
  g: THREE.BufferGeometry,
  p: [number, number, number] = [0, 0, 0],
  r: [number, number, number] = [0, 0, 0],
  s: [number, number, number] | number = 1
) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], "YXZ")),
    typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)
  );
  g.applyMatrix4(m);
  return g;
}

export function merge(list: THREE.BufferGeometry[]) {
  const ng = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute("uv");
    return n;
  });
  const out = mergeGeometries(ng, false)!;
  return out;
}

/** Folha em tira com vinco central, apontando para +X, curvando e caindo. */
export function leafGeo(
  len: number,
  wid: number,
  droop: number,
  segs: number,
  fold: number,
  c0: Col,
  c1: Col
) {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const a = new THREE.Color(c0);
  const b = new THREE.Color(c1);
  const t = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const k = i / segs;
    const x = len * k;
    const y = len * (k * 0.55 - droop * k * k * 0.9);
    const w = wid * 0.5 * Math.sin(Math.PI * Math.min(1, 0.2 + k * 0.8)) * (1 - 0.1 * k);
    const f = w * fold;
    pos.push(x, y + f, -w, x, y, 0, x, y + f, w);
    t.copy(a).lerp(b, k);
    col.push(t.r, t.g, t.b, t.r * 1.12, t.g * 1.12, t.b * 1.12, t.r, t.g, t.b);
    if (i < segs) {
      const r0 = i * 3;
      const r1 = r0 + 3;
      for (let j = 0; j < 2; j++) {
        idx.push(r0 + j, r0 + j + 1, r1 + j, r0 + j + 1, r1 + j + 1, r1 + j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
