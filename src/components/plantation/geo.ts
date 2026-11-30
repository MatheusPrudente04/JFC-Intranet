import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fbm } from "./terrain";
import { mulberry32 } from "./layout";
import type { CropType } from "./layout";

type G = THREE.BufferGeometry;
const C = (c: THREE.ColorRepresentation) => new THREE.Color(c);
const tmpC = new THREE.Color();

/** Pinta vértices (cor fixa ou função da posição) */
export function paint(g: G, fn: THREE.ColorRepresentation | ((x: number, y: number, z: number) => THREE.Color)): G {
  const pos = g.attributes.position;
  const arr = new Float32Array(pos.count * 3);
  const flat = typeof fn !== "function" ? C(fn) : null;
  for (let i = 0; i < pos.count; i++) {
    const c = flat ?? (fn as (x: number, y: number, z: number) => THREE.Color)(pos.getX(i), pos.getY(i), pos.getZ(i));
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

export function grad(a: string, b: string, y0: number, y1: number) {
  const ca = C(a);
  const cb = C(b);
  return (_x: number, y: number) => tmpC.lerpColors(ca, cb, Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
}

export function place(
  g: G,
  p: [number, number, number] = [0, 0, 0],
  r: [number, number, number] = [0, 0, 0],
  s: number | [number, number, number] = 1,
): G {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], "YXZ")),
    typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  );
  g.applyMatrix4(m);
  return g;
}

export function merge(list: G[]): G {
  const prepped = list.map((g) => {
    const x = g.index ? g.toNonIndexed() : g;
    x.deleteAttribute("uv");
    if (!x.attributes.normal) x.computeVertexNormals();
    return x;
  });
  const out = mergeGeometries(prepped, false)!;
  return out;
}

/** Folha curva (fita com nervura central), estende-se em +X, largura em Z */
export function leaf(o: {
  len: number;
  w: number;
  pitch?: number;
  droop?: number;
  segs?: number;
  c0: string;
  c1: string;
  ruffle?: number;
}): G {
  const { len, w, pitch = 0.6, droop = 1, segs = 5, ruffle = 0 } = o;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const a = C(o.c0);
  const b = C(o.c1);
  let x = 0;
  let y = 0;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    if (i > 0) {
      const ang = pitch - droop * (t - 0.5 / segs);
      x += (Math.cos(ang) * len) / segs;
      y += (Math.sin(ang) * len) / segs;
    }
    const hw = w * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * t)), 0.75);
    const fold = hw * 0.28;
    const rl = ruffle * Math.sin(i * 2.3);
    const rr = ruffle * Math.sin(i * 2.3 + 2);
    pos.push(x, y - fold + rl, hw, x, y, 0, x, y - fold + rr, -hw);
    tmpC.lerpColors(a, b, t);
    col.push(tmpC.r, tmpC.g, tmpC.b);
    col.push(Math.min(1, tmpC.r * 1.1), Math.min(1, tmpC.g * 1.1), Math.min(1, tmpC.b * 1.06));
    col.push(tmpC.r, tmpC.g, tmpC.b);
  }
  for (let i = 0; i < segs; i++)
    for (let k = 0; k < 2; k++) {
      const p = i * 3 + k;
      const q = p + 1;
      const r = p + 3;
      const s = q + 3;
      idx.push(p, q, r, q, s, r);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const cyl = (r0: number, r1: number, h: number, seg: number, y = h / 2) =>
  place(new THREE.CylinderGeometry(r1, r0, h, seg, 1), [0, y, 0]);

/* ============================ CULTURAS ============================ */

function corn(): G {
  const rnd = mulberry32(11);
  const P: G[] = [];
  P.push(paint(place(new THREE.CylinderGeometry(0.022, 0.04, 2.1, 6, 3), [0, 1.05, 0]), grad("#5f8a35", "#98b955", 0, 2.1)));
  for (let i = 0; i < 9; i++) {
    const y = 0.2 + i * 0.2;
    const az = i * 2.39 + rnd() * 0.4;
    const L = leaf({
      len: 0.98 - Math.abs(i - 4) * 0.05,
      w: 0.12,
      pitch: 0.95 - i * 0.07,
      droop: 1.45,
      segs: 6,
      c0: "#477f2a",
      c1: "#86b647",
      ruffle: 0.008,
    });
    P.push(place(L, [0, y, 0], [0, az, 0]));
  }
  for (const [y, az] of [
    [1.0, 0.7],
    [1.35, 3.9],
  ]) {
    const husk = paint(place(new THREE.CylinderGeometry(0.03, 0.046, 0.3, 7), [0, 0.15, 0]), "#9db95a");
    const tip = paint(place(new THREE.ConeGeometry(0.028, 0.09, 6), [0, 0.34, 0]), "#e7c548");
    const silk = paint(place(new THREE.ConeGeometry(0.018, 0.08, 5), [0, 0.42, 0]), "#9a6f3e");
    const ear = merge([husk, tip, silk]);
    place(ear, [0, 0, 0], [0, 0, -0.42]);
    place(ear, [Math.cos(az) * 0.05, y, -Math.sin(az) * 0.05], [0, az, 0]);
    P.push(ear);
  }
  for (let i = 0; i < 6; i++)
    P.push(
      place(leaf({ len: 0.32, w: 0.022, pitch: 1.15, droop: 0.7, segs: 3, c0: "#c9bb78", c1: "#e2d99b" }), [0, 2.06, 0], [0, (i / 6) * Math.PI * 2, 0]),
    );
  P.push(paint(place(new THREE.CylinderGeometry(0.004, 0.012, 0.3, 4), [0, 2.2, 0]), "#d4c98a"));
  return merge(P);
}

function wheat(): G {
  const rnd = mulberry32(3);
  const P: G[] = [];
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + rnd();
    const rr = 0.04 + rnd() * 0.07;
    const h = 0.75 + rnd() * 0.3;
    const lean = 0.04 + rnd() * 0.1;
    const stalk = paint(place(new THREE.CylinderGeometry(0.004, 0.008, h, 3), [0, h / 2, 0]), grad("#86a047", "#c8b258", 0, h));
    const head = paint(place(new THREE.CylinderGeometry(0.018, 0.012, 0.17, 5), [0, h + 0.06, 0]), grad("#cfa745", "#e1bf5a", h, h + 0.15));
    const top = paint(place(new THREE.ConeGeometry(0.012, 0.05, 5), [0, h + 0.17, 0]), "#e8cd70");
    const lf = leaf({ len: 0.3, w: 0.024, pitch: 0.95, droop: 1.1, segs: 3, c0: "#7f9a3e", c1: "#b3b25a" });
    place(lf, [0, 0.22 + rnd() * 0.15, 0], [0, a * 2, 0]);
    const m = merge([stalk, head, top, lf]);
    place(m, [Math.cos(a) * rr, 0, Math.sin(a) * rr], [lean * Math.sin(a), 0, -lean * Math.cos(a)]);
    P.push(m);
  }
  return merge(P);
}

function cabbage(): G {
  const P: G[] = [];
  const head = new THREE.SphereGeometry(0.16, 10, 8);
  place(head, [0, 0.14, 0], [0, 0, 0], [1, 0.9, 1]);
  P.push(paint(head, grad("#95bb6a", "#c3dc98", 0.02, 0.3)));
  for (let i = 0; i < 6; i++)
    P.push(place(leaf({ len: 0.17, w: 0.26, pitch: 1.3, droop: 2.1, segs: 4, c0: "#8cb662", c1: "#b6d489", ruffle: 0.004 }), [0, 0.06, 0], [0, i * 1.05, 0]));
  for (let i = 0; i < 7; i++)
    P.push(place(leaf({ len: 0.34, w: 0.38, pitch: 0.6, droop: 1.15, segs: 4, c0: "#5a8b42", c1: "#8db860", ruffle: 0.012 }), [0, 0.05, 0], [0, i * 0.9 + 0.3, 0]));
  for (let i = 0; i < 5; i++)
    P.push(place(leaf({ len: 0.42, w: 0.42, pitch: 0.18, droop: 0.5, segs: 4, c0: "#4d7c3a", c1: "#78a553", ruffle: 0.014 }), [0, 0.02, 0], [0, i * 1.3, 0]));
  return merge(P);
}

function lettuce(): G {
  const P: G[] = [];
  const rings: [number, number, number, number, number][] = [
    [8, 0.22, 0.17, 0.4, 1.0],
    [6, 0.17, 0.15, 0.85, 1.2],
    [5, 0.12, 0.12, 1.3, 1.0],
  ];
  rings.forEach(([n, len, w, pitch, droop], r) => {
    for (let i = 0; i < n; i++)
      P.push(
        place(leaf({ len, w, pitch, droop, segs: 4, c0: "#6aa43e", c1: "#bfe085", ruffle: 0.016 }), [0, 0.02 + r * 0.02, 0], [0, (i / n) * Math.PI * 2 + r * 0.7, 0]),
      );
  });
  return merge(P);
}

function tomato(): G {
  const rnd = mulberry32(17);
  const P: G[] = [];
  P.push(paint(cyl(0.012, 0.012, 1.55, 5), "#a47c52"));
  P.push(paint(place(new THREE.CylinderGeometry(0.01, 0.018, 1.3, 5), [0.04, 0.65, 0]), "#5c8a36"));
  for (let k = 0; k < 8; k++) {
    const y = 0.25 + k * 0.15;
    for (let j = 0; j < 2; j++)
      P.push(
        place(leaf({ len: 0.3, w: 0.15, pitch: 0.45, droop: 0.85, segs: 4, c0: "#477a2c", c1: "#6fa23f", ruffle: 0.012 }), [0.04, y, 0], [0, k * 1.9 + j * Math.PI + rnd() * 0.5, 0]),
      );
  }
  for (let k = 0; k < 7; k++) {
    const a = rnd() * Math.PI * 2;
    const y = 0.35 + rnd() * 0.8;
    const ripe = rnd() > 0.3;
    const f = place(new THREE.SphereGeometry(0.048, 8, 6), [0.04 + Math.cos(a) * 0.11, y, Math.sin(a) * 0.11], [0, 0, 0], [1, 0.9, 1]);
    P.push(paint(f, ripe ? "#d53b27" : "#9cbd4c"));
    P.push(paint(place(new THREE.ConeGeometry(0.03, 0.025, 5), [0.04 + Math.cos(a) * 0.11, y + 0.045, Math.sin(a) * 0.11]), "#4a7a2a"));
  }
  return merge(P);
}

function pumpkin(): G {
  const P: G[] = [];
  const b = new THREE.SphereGeometry(0.22, 18, 12);
  const pos = b.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c0 = C("#c4600f");
  const c1 = C("#f19128");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const th = Math.atan2(z, x);
    const f = 1 + 0.09 * Math.cos(th * 10);
    pos.setXYZ(i, x * f, pos.getY(i) * 0.78 + 0.17, z * f);
    tmpC.lerpColors(c0, c1, (f - 0.91) / 0.18);
    col[i * 3] = tmpC.r;
    col[i * 3 + 1] = tmpC.g;
    col[i * 3 + 2] = tmpC.b;
  }
  b.setAttribute("color", new THREE.BufferAttribute(col, 3));
  b.computeVertexNormals();
  P.push(b);
  P.push(paint(place(new THREE.CylinderGeometry(0.018, 0.032, 0.1, 6), [0, 0.37, 0], [0.2, 0, 0.15]), "#6b7a3a"));
  for (let i = 0; i < 3; i++)
    P.push(
      place(leaf({ len: 0.55, w: 0.62, pitch: 0.4, droop: 0.55, segs: 5, c0: "#3a7229", c1: "#6aa142", ruffle: 0.025 }), [0, 0.1, 0], [0, i * 2.1 + 0.5, 0]),
    );
  return merge(P);
}

function carrot(): G {
  const P: G[] = [];
  for (let c = 0; c < 3; c++) {
    const ox = (c - 1) * 0.11;
    for (let i = 0; i < 6; i++)
      P.push(
        place(leaf({ len: 0.34, w: 0.045, pitch: 1.15, droop: 0.7, segs: 3, c0: "#3f8a35", c1: "#7fcb58" }), [ox, 0, (c % 2) * 0.05], [0, i * 1.05 + c, 0]),
      );
    P.push(paint(place(new THREE.ConeGeometry(0.03, 0.06, 6), [ox, 0.01, (c % 2) * 0.05], [Math.PI, 0, 0]), "#ee8620"));
  }
  return merge(P);
}

function sunflower(): G {
  const P: G[] = [];
  P.push(paint(place(new THREE.CylinderGeometry(0.02, 0.03, 2.05, 6), [0, 1.025, 0]), grad("#4f7f2c", "#7aa64a", 0, 2)));
  for (let i = 0; i < 6; i++)
    P.push(
      place(leaf({ len: 0.42, w: 0.3, pitch: 0.5, droop: 1.0, segs: 4, c0: "#3f7428", c1: "#6a9c3f", ruffle: 0.015 }), [0, 0.35 + i * 0.28, 0], [0, i * 2.2, 0]),
    );
  const head: G[] = [];
  head.push(paint(place(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), [0, 0, 0]), grad("#3d2610", "#5a3a1a", -0.03, 0.03)));
  head.push(paint(place(new THREE.CylinderGeometry(0.17, 0.05, 0.05, 12), [0, -0.05, 0]), "#5f8a34"));
  for (let i = 0; i < 20; i++)
    head.push(
      place(leaf({ len: 0.15, w: 0.065, pitch: 0.02, droop: -0.2, segs: 2, c0: "#f2b813", c1: "#ffd62a" }), [Math.cos((i / 20) * 6.283) * 0.14, 0.02, Math.sin((i / 20) * 6.283) * 0.14], [0, -(i / 20) * 6.283, 0]),
    );
  const h = merge(head);
  place(h, [0, 0, 0], [1.1, 0, 0]);
  place(h, [0, 2.07, 0.05]);
  P.push(h);
  return merge(P);
}

const cache: Partial<Record<CropType, G>> = {};
const builders: Record<CropType, () => G> = { corn, wheat, cabbage, lettuce, tomato, pumpkin, carrot, sunflower };
export function cropGeo(t: CropType): G {
  return (cache[t] ??= builders[t]());
}

/* ============================ ÁRVORES / VEGETAÇÃO ============================ */

function blob(r: number, detail: number, at: [number, number, number], c0: string, c1: string, seed: number, y0: number, y1: number) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = fbm(x * 1.4 + seed, z * 1.4 + y * 1.1, 3);
    const f = 0.8 + n * 0.45;
    pos.setXYZ(i, x * f, y * f * 0.92, z * f);
  }
  g.computeVertexNormals();
  place(g, at);
  const a = C(c0);
  const b = C(c1);
  paint(g, (x, y, z) => {
    const sp = fbm(x * 2.2, z * 2.2 + y, 2);
    return tmpC.lerpColors(a, b, Math.min(1, Math.max(0, (y - y0) / (y1 - y0)) * 0.8 + sp * 0.35));
  });
  return g;
}

export function oakGeo(hi: boolean): G {
  const rnd = mulberry32(hi ? 5 : 9);
  const P: G[] = [];
  const d = hi ? 2 : 1;
  P.push(paint(place(new THREE.CylinderGeometry(0.3, 0.55, 4.2, hi ? 9 : 6, 2), [0, 2.1, 0]), grad("#4a3a29", "#6a543a", 0, 4)));
  if (hi) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + 0.4;
      const br = paint(place(new THREE.CylinderGeometry(0.07, 0.17, 2.6, 6), [0, 1.3, 0]), "#5a4630");
      place(br, [0, 0, 0], [0, 0, -0.75]);
      place(br, [Math.cos(a) * 0.1, 3.5, Math.sin(a) * 0.1], [0, a, 0]);
      P.push(br);
    }
  }
  const n = hi ? 9 : 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd();
    const rr = i === 0 ? 0 : 1.7 + rnd() * 0.9;
    const y = 6 + rnd() * 2.2 + (i === 0 ? 1.4 : 0);
    P.push(blob(1.9 + rnd() * 0.8, d, [Math.cos(a) * rr, y, Math.sin(a) * rr], "#2f6a2a", "#7db04a", i * 3.1, 4.5, 10));
  }
  return merge(P);
}

export function pineGeo(): G {
  const rnd = mulberry32(2);
  const P: G[] = [];
  P.push(paint(place(new THREE.CylinderGeometry(0.16, 0.3, 2.4, 6), [0, 1.2, 0]), "#4a3a2a"));
  for (let k = 0; k < 5; k++) {
    const r = 2.4 - k * 0.42;
    const h = 2.7;
    const y = 1.5 + k * 1.45;
    const g = new THREE.ConeGeometry(r, h, 9, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0) {
        const j = 0.85 + rnd() * 0.3;
        pos.setX(i, pos.getX(i) * j);
        pos.setZ(i, pos.getZ(i) * j);
      }
    }
    g.computeVertexNormals();
    place(g, [0, y + h / 2, 0], [0, k * 0.7, 0]);
    P.push(paint(g, grad("#1b4426", "#37733f", y, y + h)));
  }
  return merge(P);
}

export function tuftGeo(): G {
  const P: G[] = [];
  for (let i = 0; i < 6; i++)
    P.push(
      place(leaf({ len: 0.34 + (i % 3) * 0.1, w: 0.04, pitch: 1.3, droop: 0.75, segs: 3, c0: "#46792b", c1: "#9bc45c" }), [0, 0, 0], [0, i * 1.05, 0]),
    );
  return merge(P);
}

export function flowerGeo(): G {
  const P: G[] = [];
  P.push(paint(cyl(0.006, 0.006, 0.4, 3), "#4f8a30"));
  for (let i = 0; i < 6; i++)
    P.push(place(leaf({ len: 0.05, w: 0.035, pitch: 0.1, droop: 0, segs: 1, c0: "#ffffff", c1: "#ffffff" }), [0, 0.4, 0], [0, (i / 6) * Math.PI * 2, 0]));
  P.push(paint(place(new THREE.SphereGeometry(0.018, 5, 4), [0, 0.41, 0]), "#f5c518"));
  return merge(P);
}

export function reedGeo(): G {
  const P: G[] = [];
  for (let i = 0; i < 5; i++)
    P.push(
      place(leaf({ len: 1.2 + (i % 2) * 0.3, w: 0.05, pitch: 1.4, droop: 0.55, segs: 4, c0: "#5a7f36", c1: "#9bb35a" }), [0, 0, 0], [0, i * 1.3, 0]),
    );
  P.push(paint(cyl(0.006, 0.006, 1.3, 3), "#7f9a4a"));
  P.push(paint(place(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6), [0, 1.35, 0]), "#5a3b22"));
  return merge(P);
}
