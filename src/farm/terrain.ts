import * as THREE from "three";
import { clamp, smoothstep, mulberry32 } from "./shared";

/* ---------------- ruído ---------------- */
const hash = (x: number, y: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    n += a;
    f *= 2;
    a *= 0.5;
  }
  return s / n;
}

/* ---------------- altura do mundo ----------------
   Plano e limpo na area da fazenda; colinas ao redor; cordilheira ao fundo. */
export const FLAT_X = 68;
export const FLAT_Z0 = -40;
export const FLAT_Z1 = 54;

export function H(x: number, z: number) {
  const fx = Math.max(0, Math.abs(x) - FLAT_X);
  const fz = z > FLAT_Z1 ? z - FLAT_Z1 : z < FLAT_Z0 ? FLAT_Z0 - z : 0;
  const dist = Math.hypot(fx, fz);
  const edge = smoothstep(0, 55, dist);
  let h = edge * (fbm(x * 0.017 + 3, z * 0.017 + 7, 4) * 15 - 2.5);

  const m = smoothstep(55, 250, -z - 30);
  if (m > 0) {
    const r = 1 - Math.abs(2 * fbm(x * 0.0075 + 11, z * 0.0075 + 2, 5) - 1);
    const big = 0.55 + 0.45 * fbm(x * 0.004 + 40, z * 0.004, 3);
    h += Math.pow(r, 1.5) * 44 * m * big;
  }
  const sideM = smoothstep(130, 330, Math.abs(x)) * smoothstep(40, -100, z + 0);
  if (sideM > 0) {
    const r = 1 - Math.abs(2 * fbm(x * 0.0065 + 90, z * 0.0065 + 9, 4) - 1);
    h += Math.pow(r, 1.4) * 36 * sideM;
  }
  return h;
}

/* ---------------- malha do terreno (grade não-uniforme) ---------------- */
export function buildTerrain() {
  const NX = 128;
  const NZ = 110;
  const xs: number[] = [];
  const zs: number[] = [];
  for (let i = 0; i <= NX; i++) {
    const u = (i / NX) * 2 - 1;
    xs.push(440 * Math.sign(u) * Math.pow(Math.abs(u), 1.8));
  }
  for (let j = 0; j <= NZ; j++) {
    const u = j / NZ;
    zs.push(120 - 560 * Math.pow(u, 1.5));
  }

  const pos = new Float32Array((NX + 1) * (NZ + 1) * 3);
  const col = new Float32Array((NX + 1) * (NZ + 1) * 3);
  const uv = new Float32Array((NX + 1) * (NZ + 1) * 2);
  const c = new THREE.Color();
  const grassA = new THREE.Color("#5d9a3f");
  const grassB = new THREE.Color("#79ab45");
  const grassD = new THREE.Color("#3e7a35");
  const forest = new THREE.Color("#2f6030");
  const rock = new THREE.Color("#85796a");
  const rockD = new THREE.Color("#5f5851");
  const snow = new THREE.Color("#f3f6f9");
  const dry = new THREE.Color("#a8a060");

  let k = 0;
  for (let j = 0; j <= NZ; j++) {
    for (let i = 0; i <= NX; i++) {
      const x = xs[i];
      const z = zs[j];
      const h = H(x, z);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      uv[k * 2] = x / 9;
      uv[k * 2 + 1] = z / 9;

      // declive aproximado
      const sx = H(x + 4, z) - H(x - 4, z);
      const sz = H(x, z + 4) - H(x, z - 4);
      const slope = Math.hypot(sx, sz) / 8;

      const n1 = fbm(x * 0.035, z * 0.035, 3);
      const n2 = fbm(x * 0.012 + 20, z * 0.012, 3);
      c.copy(grassA).lerp(grassB, n1);
      c.lerp(grassD, smoothstep(0.5, 0.8, n2) * 0.7);
      c.lerp(dry, smoothstep(0.62, 0.85, fbm(x * 0.02 + 70, z * 0.02 + 5, 2)) * 0.25);
      c.lerp(forest, smoothstep(4, 16, h) * 0.8);
      c.lerp(rock, smoothstep(0.55, 1.1, slope) + smoothstep(22, 34, h) * 0.8);
      c.lerp(rockD, smoothstep(0.9, 1.6, slope) * 0.6);
      c.lerp(snow, smoothstep(34, 40, h + n1 * 5 + slope * 4));
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
      k++;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i;
      const b = a + 1;
      const d = a + NX + 1;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------------- texturas procedurais (canvas) ---------------- */
function canvasTex(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** textura cinza p/ multiplicar a cor do terreno (relva) */
export function grassTexture() {
  return canvasTex(256, (ctx, s) => {
    const r = mulberry32(5);
    ctx.fillStyle = "#c9c9c9";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const v = 150 + Math.floor(r() * 105);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.5)`;
      ctx.lineWidth = 1 + r() * 1.2;
      const x = r() * s;
      const y = r() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 8);
      ctx.stroke();
    }
  });
}

export function soilTexture(repeatX = 1, repeatY = 1) {
  const t = canvasTex(256, (ctx, s) => {
    const r = mulberry32(9);
    ctx.fillStyle = "#6b4e32";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2200; i++) {
      const v = Math.floor(60 + r() * 70);
      ctx.fillStyle = `rgba(${v + 30},${v + 8},${v - 20},${0.25 + r() * 0.4})`;
      ctx.beginPath();
      ctx.arc(r() * s, r() * s, 0.8 + r() * 2.6, 0, 7);
      ctx.fill();
    }
  });
  t.repeat.set(repeatX, repeatY);
  return t;
}

export function dirtRoadTexture() {
  return canvasTex(256, (ctx, s) => {
    const r = mulberry32(21);
    ctx.fillStyle = "#a58b66";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2500; i++) {
      const v = Math.floor(120 + r() * 80);
      ctx.fillStyle = `rgba(${v + 25},${v + 5},${v - 40},${0.2 + r() * 0.45})`;
      ctx.beginPath();
      ctx.arc(r() * s, r() * s, 0.6 + r() * 2.4, 0, 7);
      ctx.fill();
    }
  });
}

export function plankTexture(base: string, dark: string) {
  return canvasTex(128, (ctx, s) => {
    const r = mulberry32(33);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    const n = 8;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
      ctx.fillRect((i * s) / n, 0, s / n, s);
      ctx.fillStyle = dark;
      ctx.fillRect((i * s) / n, 0, 2, s);
    }
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
      ctx.fillRect(r() * s, r() * s, 1, 6 + r() * 16);
    }
  });
}

export function waterTexture() {
  return canvasTex(128, (ctx, s) => {
    const r = mulberry32(77);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(150,190,210,${0.15 + r() * 0.3})`;
      ctx.lineWidth = 1;
      const x = r() * s;
      const y = r() * s;
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + r() * 10, 1 + r() * 2, 0, 0, 7);
      ctx.stroke();
    }
  });
}

export { clamp };
