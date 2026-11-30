import * as THREE from "three";
import { uniforms } from "./fx";
import { mulberry32 } from "./layout";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Injeta vento (instanciado), crescimento inicial, neve e molhado em um MeshStandardMaterial */
export function patch<T extends THREE.Material>(
  mat: T,
  o: { sway?: number; snow?: number; intro?: boolean } = {},
): T {
  const sway = o.sway ?? 0;
  const snow = o.snow ?? 0.8;
  const intro = !!o.intro;
  const wind = sway > 0
    ? `
#ifdef USE_INSTANCING
  vec3 wip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#else
  vec3 wip = vec3(modelMatrix[3][0], modelMatrix[3][1], modelMatrix[3][2]);
#endif
  float whgt = max(position.y, 0.0);
  float wbend = whgt * whgt * ${sway.toFixed(4)};
  float wgust = sin(wip.x * 0.05 + wip.z * 0.035 - uTime * (0.9 + uWind * 1.6)) * 0.5 + 0.5;
  float wfl = sin(uTime * (1.8 + uWind * 3.0) + wip.x * 1.3 + wip.z * 0.9 + position.y * 1.5);
  float wamp = (0.03 + 0.2 * uWind) * (0.35 + wgust);
  transformed.x += (0.55 * wgust + 0.35 * wfl + 0.2) * wamp * wbend;
  transformed.z += wfl * wamp * wbend * 0.5;
  ${
    intro
      ? `float wg = clamp(uIntro - length(wip.xz) * 0.018 - fract(sin(dot(wip.xz, vec2(12.9898, 78.233))) * 43758.5453) * 0.4, 0.0, 1.0);
  transformed *= mix(0.03, 1.0, wg * wg * (3.0 - 2.0 * wg));`
      : ""
  }
`
    : "";
  (mat as any).onBeforeCompile = (sh: any) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWind;\nuniform float uIntro;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + wind);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSnow;\nuniform float uWet;")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
  float wUp = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98), uSnow * ${snow.toFixed(2)} * smoothstep(0.3, 0.85, wUp));
  diffuseColor.rgb *= 1.0 - uWet * 0.28;
  roughnessFactor = mix(roughnessFactor, 0.3, uWet * 0.6);`,
      );
  };
  mat.customProgramCacheKey = () => `patch-${sway}-${snow}-${intro}`;
  return mat;
}

/* ------------------------- texturas procedurais ------------------------- */

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c;
}

function toTex(c: HTMLCanvasElement, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ruído suave cinza-claro (multiplica a cor de vértice) */
export function noiseTexture(rx = 1, ry = 1, lo = 0.72, speckle = 0.2) {
  const c = canvas(256);
  const x = c.getContext("2d")!;
  const rnd = mulberry32(7);
  const img = x.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const px = i % 256;
    const py = Math.floor(i / 256);
    const n =
      0.5 +
      0.25 * Math.sin(px * 0.11 + Math.sin(py * 0.07) * 2) +
      0.25 * Math.sin(py * 0.13 + Math.sin(px * 0.05) * 2.5);
    const v = lo + (1 - lo) * (n * 0.6 + rnd() * speckle + 0.2);
    const g = Math.min(255, Math.floor(v * 255));
    img.data[i * 4] = g;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = g;
    img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return toTex(c, rx, ry);
}

/** Tábuas verticais de madeira (1 tile = ~1,2 m) */
export function plankTexture(base: string, rx = 1, ry = 1) {
  const c = canvas(256);
  const x = c.getContext("2d")!;
  const rnd = mulberry32(21);
  x.fillStyle = base;
  x.fillRect(0, 0, 256, 256);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const w = 256 / n;
    x.fillStyle = `rgba(${rnd() > 0.5 ? "0,0,0" : "255,255,255"},${0.04 + rnd() * 0.1})`;
    x.fillRect(i * w, 0, w, 256);
    for (let k = 0; k < 40; k++) {
      x.strokeStyle = `rgba(0,0,0,${0.03 + rnd() * 0.06})`;
      x.beginPath();
      const px = i * w + rnd() * w;
      x.moveTo(px, rnd() * 256);
      x.lineTo(px + (rnd() - 0.5) * 3, rnd() * 256);
      x.stroke();
    }
    x.fillStyle = "rgba(0,0,0,0.55)";
    x.fillRect(i * w, 0, 2, 256);
  }
  return toTex(c, rx, ry);
}

/** Telhas / chapa ondulada (listras horizontais) */
export function roofTexture(base: string, rx = 1, ry = 1, rows = 10) {
  const c = canvas(256);
  const x = c.getContext("2d")!;
  const rnd = mulberry32(5);
  x.fillStyle = base;
  x.fillRect(0, 0, 256, 256);
  const h = 256 / rows;
  for (let r = 0; r < rows; r++) {
    x.fillStyle = `rgba(0,0,0,${0.18 + rnd() * 0.04})`;
    x.fillRect(0, r * h + h - 3, 256, 3);
    const tiles = 8;
    for (let t = 0; t < tiles; t++) {
      x.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${rnd() * 0.07})`;
      x.fillRect(t * (256 / tiles) + (r % 2) * 16, r * h, 256 / tiles, h - 3);
      x.fillStyle = "rgba(0,0,0,0.12)";
      x.fillRect(t * (256 / tiles) + (r % 2) * 16, r * h, 1.5, h - 3);
    }
  }
  return toTex(c, rx, ry);
}

/** Normal map de água (ondas) — animar o offset */
export function waterNormalTexture() {
  const S = 256;
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x / S) * Math.PI * 2;
      const v = (y / S) * Math.PI * 2;
      h[y * S + x] =
        Math.sin(u * 3 + Math.sin(v * 2) * 1.5) * 0.5 +
        Math.sin(v * 5 + Math.sin(u * 3) * 1.2) * 0.35 +
        Math.sin((u + v) * 7) * 0.15;
    }
  const c = canvas(S);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)];
      const dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
      const nx = -dx * 1.4;
      const ny = -dy * 1.4;
      const l = Math.hypot(nx, ny, 1);
      const i = (y * S + x) * 4;
      img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return toTex(c, 6, 4, false);
}

export function radialTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  const c = canvas(128);
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
