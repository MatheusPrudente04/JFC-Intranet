import * as THREE from "three";
import { useLayoutEffect, useMemo, useRef } from "react";
import { leafGeo, merge, paint, place, windify, mulberry32 } from "./shared";
import { soilTexture } from "./terrain";
import { Vegetable } from "./Vegetable";
import type { VegetableVariety } from "./Vegetable";

/* ============================================================
   LAVOURA — 6 culturas procedurais, cada uma é 1 InstancedMesh.
   O balanço do vento acontece no vertex shader (sem CPU).
   ============================================================ */
export const FIELD_W = 56;
export const FIELD_Z0 = -18.6;
export const FIELD_Z1 = 10.6;

type Kind = "sunflower" | "corn" | "tomato" | "cabbage" | "lettuce" | "carrot";

const ico = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d);
const cylG = (rt: number, rb: number, h: number, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);
const coneG = (r: number, h: number, s = 4) => new THREE.ConeGeometry(r, h, s);
const sphG = (r: number, w = 6, h = 5) => new THREE.SphereGeometry(r, w, h);
const TAU = Math.PI * 2;

function cornGeo() {
  const H = 1.9;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(cylG(0.032, 0.05, H, 6), [0, H / 2, 0]), "#5c8a2e", "#8fb445", 0, H));
  for (let i = 0; i < 7; i++) {
    const y = 0.2 + i * 0.2;
    const len = 1.05 - i * 0.07;
    parts.push(place(leafGeo(len, 0.18, 0.95, 4, 0.35, "#3d7628", "#86b23c"), [0, y, 0], [0, i * 2.4, 0.3]));
  }
  for (let e = 0; e < 2; e++) {
    const ear: THREE.BufferGeometry[] = [];
    ear.push(paint(place(sphG(0.06), [0, 0, 0], [0, 0, 0], [1, 3, 1]), "#7ea43f", "#a8c75a", -0.2, 0.2));
    ear.push(paint(place(sphG(0.04), [0, 0.2, 0], [0, 0, 0], [1, 1.1, 1]), "#e8c545"));
    ear.push(paint(place(coneG(0.03, 0.12, 4), [0, 0.3, 0]), "#8b6a3a"));
    const g = merge(ear);
    parts.push(place(g, [0.09 * (e ? -1 : 1), 0.85 + e * 0.22, 0], [0, e * 2.7, e ? 0.5 : -0.5]));
  }
  for (let i = 0; i < 6; i++) {
    parts.push(paint(place(coneG(0.014, 0.42, 3), [0, H + 0.1, 0], [0, (i * TAU) / 6, 0.5]), "#c9b968", "#e6d98f", H - 0.1, H + 0.4));
  }
  return merge(parts);
}

function sunflowerGeo() {
  const H = 2.1;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(cylG(0.038, 0.058, H, 6), [0, H / 2, 0]), "#4a7a28", "#68922f", 0, H));
  for (let i = 0; i < 6; i++) {
    parts.push(place(leafGeo(0.6, 0.42, 0.55, 3, 0.25, "#3a7222", "#62a034"), [0, 0.35 + i * 0.27, 0], [0, i * 2.4, 0.35]));
  }
  const head: THREE.BufferGeometry[] = [];
  head.push(paint(place(cylG(0.22, 0.22, 0.07, 12), [0, 0, 0]), "#3a2411"));
  head.push(paint(place(cylG(0.13, 0.13, 0.06, 10), [0, 0.02, 0]), "#5b3a1b"));
  head.push(paint(place(cylG(0.2, 0.05, 0.12, 8), [0, -0.08, 0]), "#4f7f2a"));
  for (let ring = 0; ring < 2; ring++) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const g = leafGeo(0.2 + ring * 0.04, 0.11, 0.5, 2, 0.0, ring ? "#f0ac00" : "#e69f00", ring ? "#ffd62e" : "#fcc415");
      const a = ((i + ring * 0.5) * TAU) / n;
      head.push(place(g, [Math.cos(a) * 0.17, 0.02 + ring * 0.015, -Math.sin(a) * 0.17], [0, a, 0], 1));
    }
  }
  const hg = merge(head);
  parts.push(place(hg, [0, H - 0.02, 0.1], [1.15, 0, 0]));
  return merge(parts);
}

function cabbageGeo() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(ico(0.2, 1), [0, 0.2, 0], [0, 0, 0], [1, 0.9, 1]), "#8fbb70", "#b9d6a0", 0, 0.4));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + (i % 2) * 0.2;
    parts.push(place(leafGeo(0.44, 0.42, -0.25, 3, 0.5, "#527f42", "#8bb872"), [0, 0.04, 0], [0, a, 0.22]));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    parts.push(place(leafGeo(0.32, 0.32, -1.0, 3, 0.4, "#8dbf74", "#c8e1b0"), [0, 0.1, 0], [0, a, 0.8]));
  }
  return merge(parts);
}

function lettuceGeo() {
  const parts: THREE.BufferGeometry[] = [];
  const rings = [
    { n: 6, len: 0.32, tilt: 0.35, y: 0.02, w: 0.22 },
    { n: 5, len: 0.26, tilt: 0.7, y: 0.05, w: 0.2 },
    { n: 4, len: 0.2, tilt: 1.1, y: 0.07, w: 0.17 },
  ];
  rings.forEach((r, j) => {
    for (let i = 0; i < r.n; i++) {
      const a = (i / r.n) * TAU + j * 0.5;
      parts.push(place(leafGeo(r.len, r.w, 0.3, 3, 0.75, "#cfe595", "#7cb73c"), [0, r.y, 0], [0, a, r.tilt]));
    }
  });
  return merge(parts);
}

function tomatoGeo() {
  const H = 1.15;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(new THREE.BoxGeometry(0.03, 1.4, 0.03), [0.13, 0.7, 0]), "#9a794a"));
  parts.push(paint(place(cylG(0.016, 0.026, H, 5), [0, H / 2, 0]), "#5a8a30", "#7aa640", 0, H));
  for (let i = 0; i < 9; i++) {
    const y = 0.18 + i * 0.11;
    const yaw = i * 2.4;
    parts.push(place(leafGeo(0.4, 0.15, 0.7, 3, 0.4, "#3b7528", "#6aa23f"), [0, y, 0], [0, yaw, 0.3]));
    parts.push(place(leafGeo(0.24, 0.1, 0.5, 2, 0.3, "#3b7528", "#6aa23f"), [0, y, 0], [0, yaw + 0.7, 0.35]));
    parts.push(place(leafGeo(0.24, 0.1, 0.5, 2, 0.3, "#3b7528", "#6aa23f"), [0, y, 0], [0, yaw - 0.7, 0.35]));
  }
  const fr: [number, number, number, string][] = [
    [0.17, 0.32, 0.05, "#cf3326"],
    [-0.14, 0.42, 0.12, "#d63a2a"],
    [0.1, 0.5, -0.17, "#cf3326"],
    [-0.1, 0.6, -0.1, "#e8742a"],
    [0.15, 0.68, 0.1, "#d63a2a"],
    [-0.16, 0.78, 0.04, "#86a83c"],
    [0.08, 0.86, -0.12, "#7da23a"],
    [0.0, 0.26, 0.17, "#cf3326"],
  ];
  fr.forEach(([x, y, z, c]) => parts.push(paint(place(ico(0.062, 1), [x, y, z]), c)));
  return merge(parts);
}

function carrotGeo() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(cylG(0.045, 0.05, 0.04, 6), [0, 0.02, 0]), "#e8812a"));
  const r = mulberry32(4);
  for (let i = 0; i < 8; i++) {
    parts.push(place(leafGeo(0.42, 0.07, 0.55, 2, 0.2, "#4a8a2c", "#7bb848"), [0, 0.03, 0], [0, r() * TAU, 0.7 + r() * 0.5]));
  }
  return merge(parts);
}

const BUILD: Record<Kind, () => THREE.BufferGeometry> = {
  sunflower: sunflowerGeo,
  corn: cornGeo,
  tomato: tomatoGeo,
  cabbage: cabbageGeo,
  lettuce: lettuceGeo,
  carrot: carrotGeo,
};

interface Band {
  kind: Kind;
  rows: number[];
  dx: number;
  scale: [number, number];
  stiff: number;
  mound: number;
  mh: number;
  xRange?: [number, number];
}

const BANDS: Band[] = [
  { kind: "sunflower", rows: [-16.6, -14.9], dx: 1.6, scale: [0.9, 1.15], stiff: 0.9, mound: 0.45, mh: 0.22 },
  { kind: "corn", rows: [-12.6, -11.1, -9.6, -8.1, -6.6], dx: 0.82, scale: [0.88, 1.15], stiff: 1, mound: 0.4, mh: 0.2 },
  { kind: "tomato", rows: [-4.2, -2.7, -1.2], dx: 1.05, scale: [0.9, 1.1], stiff: 0.9, mound: 0.42, mh: 0.2 },
  { kind: "cabbage", rows: [0.8, 2.2], dx: 1.0, scale: [0.85, 1.2], stiff: 1.4, mound: 0.45, mh: 0.17 },
  { kind: "lettuce", rows: [4.0, 4.9, 5.8, 6.7], dx: 0.62, scale: [0.85, 1.15], stiff: 2, mound: 0.34, mh: 0.12 },
  { kind: "carrot", rows: [8.3, 8.9, 9.5], dx: 0.34, scale: [0.85, 1.15], stiff: 2, mound: 0.22, mh: 0.1 },
];

function CropBand({ band, seed }: { band: Band; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const geo = useMemo(() => BUILD[band.kind](), [band.kind]);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
    return windify(m, band.stiff, true);
  }, [band.stiff]);

  const items = useMemo(() => {
    const r = mulberry32(seed);
    const list: { x: number; z: number; s: number; ry: number; c: THREE.Color }[] = [];
    const x0 = band.xRange?.[0] ?? -FIELD_W / 2 + 1;
    const width = band.xRange ? band.xRange[1] - x0 : FIELD_W - 1.5;
    for (const z of band.rows) {
      const n = Math.floor(width / band.dx);
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.5) * band.dx + (r() - 0.5) * band.dx * 0.25;
        const c = new THREE.Color("#ffffff");
        if (band.kind === "lettuce") {
          if (r() < 0.22) c.setRGB(1.0, 0.42, 0.5);
          else c.setRGB(0.88 + r() * 0.12, 1, 0.8 + r() * 0.2);
        } else if (band.kind === "cabbage") {
          if (r() < 0.25) c.setRGB(0.75, 0.55, 0.9);
          else c.setRGB(0.9 + r() * 0.1, 1, 0.9 + r() * 0.1);
        } else if (band.kind === "corn" || band.kind === "carrot") {
          c.setRGB(0.85 + r() * 0.15, 0.92 + r() * 0.1, 0.8 + r() * 0.2);
        }
        list.push({
          x,
          z: z + (r() - 0.5) * 0.12,
          s: band.scale[0] + r() * (band.scale[1] - band.scale[0]),
          ry: r() * TAU,
          c,
        });
      }
    }
    return list;
  }, [band, seed]);

  useLayoutEffect(() => {
    const d = new THREE.Object3D();
    items.forEach((it, i) => {
      d.position.set(it.x, 0.02 + band.mh * 0.9, it.z);
      d.rotation.set(0, it.ry, 0);
      d.scale.setScalar(it.s);
      d.updateMatrix();
      ref.current.setMatrixAt(i, d.matrix);
      ref.current.setColorAt(i, it.c);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [items]);

  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[geo, material, items.length]}
      receiveShadow
      frustumCulled={false}
    />
  );
}

function VegetableBand({ band, seed }: { band: Band; seed: number }) {
  const items = useMemo(() => {
    const r = mulberry32(seed);
    const x0 = band.xRange?.[0] ?? -FIELD_W / 2 + 1;
    const width = band.xRange ? band.xRange[1] - x0 : FIELD_W - 1.5;
    const varieties: VegetableVariety[] = ["repolho", "couve", "alface", "brocolis"];
    const plants: {
      position: [number, number, number];
      rotation: number;
      scale: number;
      variety: VegetableVariety;
      seed: number;
    }[] = [];

    band.rows.forEach((z, row) => {
      const count = Math.floor(width / band.dx);
      for (let i = 0; i < count; i++) {
        const x = x0 + (i + 0.5) * band.dx + (r() - 0.5) * band.dx * 0.25;
        plants.push({
          position: [x, 0.02 + band.mh * 0.9, z + (r() - 0.5) * 0.12],
          rotation: r() * TAU,
          scale: band.scale[0] + r() * (band.scale[1] - band.scale[0]),
          variety: varieties[(i + row) % varieties.length],
          seed: seed + row * count + i,
        });
      }
    });
    return plants;
  }, [band, seed]);

  return (
    <group>
      {items.map((plant, i) => <Vegetable key={i} {...plant} />)}
    </group>
  );
}

function CropRows({ band, seed }: { band: Band; seed: number }) {
  return band.kind === "sunflower"
    ? <VegetableBand band={band} seed={seed} />
    : <CropBand band={band} seed={seed} />;
}

/* canteiro (monte de terra) — perfil semi-elíptico extrudado em X */
function moundGeo() {
  const n = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    const z = -Math.cos(a);
    const y = Math.sin(a);
    pos.push(-0.5, y, z, 0.5, y, z);
    uv.push(0, i / n, 28, i / n);
    if (i < n) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function Mounds() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const geo = useMemo(moundGeo, []);
  const tex = useMemo(() => {
    const t = soilTexture(1, 1);
    return t;
  }, []);
  const list = useMemo(() => {
    const r = mulberry32(99);
    const out: { z: number; hw: number; mh: number; c: THREE.Color }[] = [];
    BANDS.forEach((b) =>
      b.rows.forEach((z) => {
        const k = 0.85 + r() * 0.2;
        out.push({ z, hw: b.mound, mh: b.mh, c: new THREE.Color().setRGB(k, k * 0.95, k * 0.9) });
      })
    );
    // faixa arada (onde o trator trabalha)
    for (let z = 12.3; z < 17.9; z += 0.62) {
      const k = 0.7 + r() * 0.12;
      out.push({ z, hw: 0.3, mh: 0.14, c: new THREE.Color().setRGB(k, k * 0.92, k * 0.85) });
    }
    return out;
  }, []);

  useLayoutEffect(() => {
    const d = new THREE.Object3D();
    list.forEach((m, i) => {
      d.position.set(0, 0.02, m.z);
      d.scale.set(FIELD_W, m.mh, m.hw);
      d.updateMatrix();
      ref.current.setMatrixAt(i, d.matrix);
      ref.current.setColorAt(i, m.c);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor!.needsUpdate = true;
  }, [list]);

  return (
    <instancedMesh ref={ref} args={[geo, undefined, list.length]} receiveShadow frustumCulled={false}>
      <meshStandardMaterial map={tex} roughness={1} />
    </instancedMesh>
  );
}

function PatchMounds({ bands, soil }: { bands: Band[]; soil: THREE.Texture }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const geo = useMemo(moundGeo, []);
  const list = useMemo(() => {
    const r = mulberry32(99);
    return bands.flatMap((band) =>
      band.rows.map((z) => {
        const k = 0.85 + r() * 0.2;
        return {
          x: ((band.xRange![0] + band.xRange![1]) / 2),
          width: band.xRange![1] - band.xRange![0],
          z,
          mh: band.mh,
          hw: band.mound,
          color: new THREE.Color().setRGB(k, k * 0.95, k * 0.9),
        };
      })
    );
  }, [bands]);

  useLayoutEffect(() => {
    const d = new THREE.Object3D();
    list.forEach((m, i) => {
      d.position.set(m.x, 0.02, m.z);
      d.scale.set(m.width, m.mh, m.hw);
      d.updateMatrix();
      ref.current.setMatrixAt(i, d.matrix);
      ref.current.setColorAt(i, m.color);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor!.needsUpdate = true;
  }, [list]);

  return (
    <instancedMesh ref={ref} args={[geo, undefined, list.length]} receiveShadow frustumCulled={false}>
      <meshStandardMaterial map={soil} roughness={1} />
    </instancedMesh>
  );
}

export function Field() {
  const soil1 = useMemo(() => soilTexture(14, 7), []);
  const soil2 = useMemo(() => soilTexture(14, 3), []);
  return (
    <group>
      {/* solo base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, (FIELD_Z0 + FIELD_Z1) / 2]} receiveShadow>
        <planeGeometry args={[FIELD_W + 2.5, FIELD_Z1 - FIELD_Z0]} />
        <meshStandardMaterial map={soil1} color="#8c6b4b" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 15]} receiveShadow>
        <planeGeometry args={[FIELD_W + 4.5, 7.6]} />
        <meshStandardMaterial map={soil2} color="#7c5d40" roughness={1} />
      </mesh>
      <Mounds />
      {BANDS.map((b, i) => (
        <CropRows key={b.kind} band={b} seed={100 + i * 17} />
      ))}
    </group>
  );
}

export function PlantationPatch({ bounds }: { bounds: [number, number, number, number] }) {
  const [x0, x1, z0, z1] = bounds;
  const margin = 0.8;
  const patchDepth = z1 - z0 - margin * 2;
  const rowCounts = BANDS.map((band) => Math.max(1, Math.round(band.rows.length * patchDepth / (FIELD_Z1 - FIELD_Z0))));
  const totalRows = rowCounts.reduce((sum, count) => sum + count, 0);
  let rowIndex = 0;
  const bands = BANDS.map((band, i) => ({
    ...band,
    rows: Array.from({ length: rowCounts[i] }, () => {
      const z = z0 + margin + ((rowIndex + 0.5) * patchDepth) / totalRows;
      rowIndex++;
      return z;
    }),
    xRange: [x0 + margin, x1 - margin] as [number, number],
  }));
  const baseSoil = useMemo(() => soilTexture(14, 7), []);
  const moundTexture = useMemo(() => soilTexture(1, 1), []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(x0 + x1) / 2, 0.015, (z0 + z1) / 2]} receiveShadow>
        <planeGeometry args={[x1 - x0, z1 - z0]} />
        <meshStandardMaterial map={baseSoil} color="#8c6b4b" roughness={1} />
      </mesh>
      <PatchMounds bands={bands} soil={moundTexture} />
      {bands.map((band, i) => <CropRows key={band.kind} band={band} seed={700 + i * 17} />)}
    </group>
  );
}
