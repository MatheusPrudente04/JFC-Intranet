import { FARM, POND } from "./layout";

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const hsh = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

export function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hsh(xi, yi), hsh(xi + 1, yi), u), lerp(hsh(xi, yi + 1), hsh(xi + 1, yi + 1), u), v);
}

export function fbm(x: number, y: number, oct = 4) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    n += a;
    f *= 2.03;
    a *= 0.5;
  }
  return s / n;
}

export function ridged(x: number, y: number, oct = 4) {
  let a = 0.5;
  let f = 1;
  let s = 0;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * (1 - Math.abs(2 * vnoise(x * f, y * f) - 1));
    n += a;
    f *= 2.1;
    a *= 0.5;
  }
  return s / n;
}

/** Altura do terreno. A fazenda é perfeitamente plana (y = 0). */
export function heightAt(x: number, z: number) {
  const dx = Math.max(Math.abs(x) - FARM.x, 0);
  const dz = z > FARM.zMax ? z - FARM.zMax : z < FARM.zMin ? FARM.zMin - z : 0;
  const d = Math.hypot(dx, dz);
  const mask = smooth(0, 42, d);

  const rolling = (fbm(x * 0.014 + 5, z * 0.014 + 9, 4) - 0.5) * 20 + 7;
  const back = smooth(-110, -280, z);
  const side = smooth(115, 270, Math.abs(x));
  const m = Math.max(back, side * 0.85);
  const r = ridged(x * 0.0052 + 3.1, z * 0.0052 + 7.7, 5);
  const peaks = fbm(x * 0.021, z * 0.021, 3);
  const mount = m * (12 + 82 * r * r + 14 * peaks);
  const micro = (fbm(x * 0.35, z * 0.35, 2) - 0.5) * 0.35;

  let h = mask * (rolling * (0.45 + 0.55 * m) + mount + micro * 1);

  const e = Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);
  h -= 1.7 * smooth(1.3, 0.15, e);
  return h;
}
