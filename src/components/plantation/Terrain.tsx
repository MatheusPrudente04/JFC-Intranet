"use client";
import * as THREE from "three";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BARN, HOUSE, LOOP, PASTURE, PLOTS, POND, WINDMILL, mulberry32 } from "./layout";
import { fbm, heightAt, smooth } from "./terrain";
import { noiseTexture, patch, waterNormalTexture } from "./materials";
import { flowerGeo, oakGeo, pineGeo, reedGeo, tuftGeo } from "./geo";
import { Inst } from "./Inst";
import type { InstItem } from "./Inst";
import { fx } from "./fx";

const K = (h: string) => new THREE.Color(h);

/* ============================ TERRENO ============================ */
export function Terrain() {
  const { geo, mat } = useMemo(() => {
    const g = new THREE.PlaneGeometry(1000, 720, 330, 240);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -160);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    const nor = g.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    const grassA = K("#5d9440");
    const grassB = K("#3d7030");
    const dry = K("#93a04e");
    const lush = K("#6aaa44");
    const forest = K("#2f5a2b");
    const rockA = K("#7d766c");
    const rockB = K("#5b564f");
    const snow = K("#f1f4f8");
    const mud = K("#4a3a28");
    const yard = K("#9a8159");
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n1 = fbm(x * 0.05, z * 0.05, 3);
      const n2 = fbm(x * 0.011 + 40, z * 0.011, 3);
      const slope = 1 - nor.getY(i);
      c.lerpColors(grassA, grassB, n1);
      c.lerp(dry, smooth(0.55, 0.78, n2) * 0.55 * (1 - smooth(20, 50, y)));
      if (x > PASTURE.x0 - 4 && x < PASTURE.x1 + 4 && z > PASTURE.z0 - 4 && z < PASTURE.z1 + 4) c.lerp(lush, 0.7);
      c.lerp(forest, smooth(28, 75, y + (n1 - 0.5) * 18) * 0.65);
      c.lerp(rockA, Math.min(1, smooth(0.16, 0.4, slope) + smooth(75, 118, y + (n2 - 0.5) * 30)));
      if (n1 > 0.5) c.lerp(rockB, (n1 - 0.5) * 0.9 * smooth(60, 100, y));
      const sn = smooth(108, 128, y + (n2 - 0.5) * 34) * (1 - smooth(0.45, 0.75, slope) * 0.6);
      c.lerp(snow, sn);
      c.lerp(mud, smooth(-0.1, -0.9, y));
      const dB = Math.hypot((x - BARN.x) / 17, (z - BARN.z + 2) / 11);
      const dH = Math.hypot((x - HOUSE.x) / 11, (z - HOUSE.z + 1) / 8);
      c.lerp(yard, Math.max(smooth(1, 0.5, dB), smooth(1, 0.5, dH)) * 0.85);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const tex = noiseTexture(160, 115, 0.74, 0.3);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.98 }), { snow: 1 });
    return { geo: g, mat: m };
  }, []);
  return <mesh geometry={geo} material={mat} receiveShadow />;
}

/* ============================ ESTRADAS ============================ */
function ribbon(pts: THREE.Vector3[], width: number, off = 0, closed = true) {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const p = pts[(i + n - 1) % n];
    const t = new THREE.Vector3().subVectors(closed || i < n - 1 ? b : a, closed || i > 0 ? p : a).normalize();
    const nx = -t.z;
    const nz = t.x;
    pos.push(a.x + nx * (off - width / 2), a.y, a.z + nz * (off - width / 2), a.x + nx * (off + width / 2), a.y, a.z + nz * (off + width / 2));
  }
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // normais para cima
  const nor = g.attributes.normal;
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
  return g;
}

export const loopCurve = new THREE.CatmullRomCurve3(
  LOOP.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  true,
  "catmullrom",
  0.5,
);
const loopSamples = loopCurve.getSpacedPoints(120);

export function distToRoad(x: number, z: number) {
  let d = 1e9;
  for (const p of loopSamples) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
  if (Math.abs(x) < 2.6 && z > -33 && z < 24) d = Math.min(d, Math.abs(x));
  return d;
}

export function Roads() {
  const { road, ruts, mat, rutMat } = useMemo(() => {
    const pts = loopCurve.getSpacedPoints(260).slice(0, -1).map((p) => new THREE.Vector3(p.x, 0.03, p.z));
    const road = ribbon(pts, 3.6);
    const ruts = [ribbon(pts.map((p) => p.clone().setY(0.036)), 0.45, -0.75), ribbon(pts.map((p) => p.clone().setY(0.036)), 0.45, 0.75)];
    const mat = patch(
      new THREE.MeshStandardMaterial({
        color: "#9a8260",
        map: noiseTexture(60, 4, 0.6, 0.4),
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      { snow: 0.9 },
    );
    const rutMat = new THREE.MeshStandardMaterial({ color: "#6e5a40", roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    return { road, ruts, mat, rutMat };
  }, []);
  const center = useMemo(() => {
    const m = patch(
      new THREE.MeshStandardMaterial({ color: "#9a8260", map: noiseTexture(2, 14, 0.6, 0.4), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      { snow: 0.9 },
    );
    return m;
  }, []);
  return (
    <group>
      <mesh geometry={road} material={mat} receiveShadow />
      {ruts.map((g, i) => (
        <mesh key={i} geometry={g} material={rutMat} receiveShadow />
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.032, -4]} material={center} receiveShadow>
        <planeGeometry args={[5, 57]} />
      </mesh>
    </group>
  );
}

/* ============================ LAGO ============================ */
const waterDay = K("#3f8a96");
const waterNight = K("#0a1824");
const waterGray = K("#52666d");
const tmp = new THREE.Color();

export function Pond() {
  const nTex = useMemo(() => waterNormalTexture(), []);
  const mat = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    nTex.offset.set(t * 0.012, t * 0.007);
    const s = fx.s;
    tmp.copy(waterNight).lerp(waterDay, s.day).lerp(waterGray, s.dark * 0.7);
    mat.current.color.copy(tmp);
    mat.current.normalScale.setScalar(0.35 + 0.9 * s.wind);
  });

  const pads = useMemo(() => {
    const rnd = mulberry32(8);
    const out: InstItem[] = [];
    for (let i = 0; i < 12; i++) {
      const a = rnd() * 6.283;
      const r = Math.sqrt(rnd()) * 0.75;
      out.push({ p: [POND.x + Math.cos(a) * r * POND.rx, -0.3, POND.z + Math.sin(a) * r * POND.rz], r: rnd() * 6, s: 0.7 + rnd() * 0.7 });
    }
    return out;
  }, []);
  const padGeo = useMemo(() => new THREE.CircleGeometry(0.42, 12, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2), []);
  const padMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3f7d38", roughness: 0.7, side: THREE.DoubleSide }), []);
  const reeds = useMemo(() => {
    const rnd = mulberry32(31);
    const out: InstItem[] = [];
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 6.283;
      const e = 0.98 + rnd() * 0.3;
      const x = POND.x + Math.cos(a) * e * POND.rx;
      const z = POND.z + Math.sin(a) * e * POND.rz;
      const b = 0.8 + rnd() * 0.3;
      out.push({ p: [x, Math.max(heightAt(x, z), -0.4), z], r: rnd() * 6, s: 0.8 + rnd() * 0.7, c: new THREE.Color(b, b, b) });
    }
    return out;
  }, []);
  const rg = useMemo(() => reedGeo(), []);
  const rm = useMemo(
    () => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), { sway: 0.3, snow: 0.5 }),
    [],
  );
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[POND.x, -0.32, POND.z]} scale={[POND.rx * 1.3, POND.rz * 1.3, 1]}>
        <circleGeometry args={[1, 56]} />
        <meshStandardMaterial ref={mat} color="#3f8a96" roughness={0.06} metalness={0.25} transparent opacity={0.9} normalMap={nTex} />
      </mesh>
      <Inst geometry={padGeo} material={padMat} items={pads} />
      <Inst geometry={rg} material={rm} items={reeds} />
    </group>
  );
}

/* ============================ FLORESTAS ============================ */
export function Forest() {
  const { pines, broad } = useMemo(() => {
    const rnd = mulberry32(99);
    const pines: InstItem[] = [];
    const broad: InstItem[] = [];
    for (let tries = 0; tries < 26000 && pines.length < 2400; tries++) {
      const x = (rnd() - 0.5) * 920;
      const z = -480 + rnd() * 620;
      if (Math.abs(x) < 70 && z > -52 && z < 62) continue;
      const dens = fbm(x * 0.012 + 3, z * 0.012 + 1, 3);
      if (dens < 0.47) continue;
      const h = heightAt(x, z);
      if (h > 82 + (dens - 0.5) * 40 || h < 0.3) continue;
      const slope = Math.abs(heightAt(x + 2, z) - h) + Math.abs(heightAt(x, z + 2) - h);
      if (slope > 3.2) continue;
      const k = 1 - h / 190;
      const b = 0.8 + rnd() * 0.35;
      const col = new THREE.Color(b * 0.95, b, b * 0.92);
      if (h < 24 && rnd() < 0.4) {
        if (broad.length < 520) broad.push({ p: [x, h - 0.2, z], r: rnd() * 6.28, s: (0.85 + rnd() * 0.7) * k, c: col });
      } else pines.push({ p: [x, h - 0.2, z], r: rnd() * 6.28, s: (0.9 + rnd() * 1.0) * k, c: col });
    }
    return { pines, broad };
  }, []);
  const pg = useMemo(() => pineGeo(), []);
  const og = useMemo(() => oakGeo(false), []);
  const m = useMemo(() => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), { sway: 0.012, snow: 0.85 }), []);
  return (
    <group>
      <Inst geometry={pg} material={m} items={pines} receive={false} />
      <Inst geometry={og} material={m} items={broad} receive={false} />
    </group>
  );
}

const FARM_TREES: [number, number, number][] = [
  [-66, -26, 1.2], [-68, -6, 1.0], [-67, 14, 1.25],
  [66, -24, 1.15], [69, -2, 1.3], [67, 18, 1.0],
  [-46, -45, 1.2], [-14, -46, 1.0], [20, -45, 1.15], [48, -42, 1.25],
];

export function FarmTrees() {
  const items = useMemo(() => {
    const rnd = mulberry32(55);
    return FARM_TREES.map(([x, z, s]) => {
      const b = 0.85 + rnd() * 0.25;
      return { p: [x, 0, z] as [number, number, number], r: rnd() * 6.28, s, c: new THREE.Color(b, b, b * 0.95) };
    });
  }, []);
  const g = useMemo(() => oakGeo(true), []);
  const m = useMemo(() => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), { sway: 0.011, snow: 0.8 }), []);
  return <Inst geometry={g} material={m} items={items} cast />;
}

/* ============================ CAPIM E FLORES ============================ */
function blocked(x: number, z: number) {
  for (const p of PLOTS) if (x > p.x0 - 1 && x < p.x1 + 1 && z > p.z0 - 1 && z < p.z1 + 1) return true;
  if (Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) < 1.12) return true;
  if (Math.abs(x - BARN.x) < 22 && z < -29) return true;
  if (Math.abs(x - HOUSE.x) < 8 && z < -31) return true;
  if (Math.hypot(x - WINDMILL.x, z - WINDMILL.z) < 5) return true;
  if (x > 8 && x < 24 && z < -23 && z > -34) return true;
  return distToRoad(x, z) < 2.4;
}

export function Meadow() {
  const { tufts, flowers } = useMemo(() => {
    const rnd = mulberry32(77);
    const tufts: InstItem[] = [];
    const fl: InstItem[][] = [[], [], [], []];
    for (let i = 0; i < 26000 && (tufts.length < 7500); i++) {
      const x = (rnd() - 0.5) * 200;
      const z = -62 + rnd() * 140;
      const lush = fbm(x * 0.04, z * 0.04, 2);
      if (rnd() > 0.35 + lush * 0.8) continue;
      if (blocked(x, z)) continue;
      const h = heightAt(x, z);
      const b = 0.8 + rnd() * 0.35;
      tufts.push({ p: [x, h, z], r: rnd() * 6.28, s: 0.7 + rnd() * 0.9, c: new THREE.Color(b, b, b * 0.9) });
      if (rnd() < 0.14) {
        const k = Math.floor(rnd() * 4);
        fl[k].push({ p: [x + (rnd() - 0.5), h, z + (rnd() - 0.5)], r: rnd() * 6.28, s: 0.8 + rnd() * 0.6 });
      }
    }
    return { tufts, flowers: fl };
  }, []);
  const tg = useMemo(() => tuftGeo(), []);
  const fg = useMemo(() => flowerGeo(), []);
  const tm = useMemo(() => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { sway: 4, snow: 0.85 }), []);
  const fms = useMemo(
    () =>
      ["#ffffff", "#ffd93b", "#d65bd0", "#ff5a4d"].map((c) =>
        patch(new THREE.MeshStandardMaterial({ vertexColors: true, color: c, roughness: 0.8, side: THREE.DoubleSide }), { sway: 4, snow: 0.6 }),
      ),
    [],
  );
  return (
    <group>
      <Inst geometry={tg} material={tm} items={tufts} receive={false} />
      {flowers.map((f, i) => (
        <Inst key={i} geometry={fg} material={fms[i]} items={f} receive={false} />
      ))}
    </group>
  );
}
