import * as THREE from "three";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { env, leafGeo, merge, paint, place, windify, terrainify, mulberry32, smoothstep, mat, box } from "./shared";
import { H, FLAT_X, FLAT_Z0, FLAT_Z1, buildTerrain, grassTexture, dirtRoadTexture, fbm } from "./terrain";

/* ============================================================
   CENÁRIO — terreno com montanhas, estradas, florestas, campo
   de grama/flores, lagoa, borboletas e pássaros.
   ============================================================ */

/* ---------------- terreno ---------------- */
export function Terrain() {
  const geo = useMemo(buildTerrain, []);
  const material = useMemo(() => {
    const t = grassTexture();
    return terrainify(new THREE.MeshStandardMaterial({ vertexColors: true, map: t, roughness: 1 }));
  }, []);
  return <mesh geometry={geo} material={material} receiveShadow frustumCulled={false} />;
}

/* ---------------- estradas de terra ---------------- */
const ROADS: [number, number, number, number][] = [
  [0, 21.6, 240, 3.4], // estrada principal
  [-31.5, 0.6, 3.2, 42], // acesso esquerdo
  [31.5, 0.6, 3.2, 42], // acesso direito
  [-43, -20, 24, 3.2], // até o celeiro
  [41, -20, 20, 3.2], // até a casa
  [-47, -24.5, 14, 6], // pátio do celeiro
  [44, -24.5, 12, 6], // pátio da casa
];

export function Roads() {
  const base = useMemo(dirtRoadTexture, []);
  return (
    <group>
      {ROADS.map(([cx, cz, w, d], i) => {
        const t = base.clone();
        t.needsUpdate = true;
        t.repeat.set(w / 5, d / 5);
        return (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.03 + i * 0.0005, cz]} receiveShadow>
            <planeGeometry args={[w, d]} />
            <meshStandardMaterial map={t} color="#d6c3a2" roughness={1} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ---------------- árvores ---------------- */
function oakGeo() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(new THREE.CylinderGeometry(0.18, 0.3, 2.6, 6), [0, 1.3, 0]), "#4f3a26", "#6b4e32", 0, 2.6));
  const blobs: [number, number, number, number, string][] = [
    [0, 3.5, 0, 1.7, "#3f7c35"],
    [1.0, 3.1, 0.4, 1.2, "#4c8b3b"],
    [-1.0, 3.3, -0.3, 1.3, "#37722f"],
    [0.1, 4.5, 0.2, 1.2, "#52923f"],
    [-0.2, 3.0, 1.0, 1.1, "#3b7832"],
  ];
  blobs.forEach(([x, y, z, r, c]) => {
    parts.push(paint(place(new THREE.IcosahedronGeometry(r, 1), [x, y, z], [0, 0, 0], [1, 0.85, 1]), c, "#8ec35a", y - r, y + r));
  });
  return merge(parts);
}
function pineGeo() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(new THREE.CylinderGeometry(0.14, 0.22, 1.6, 5), [0, 0.8, 0]), "#4a3624"));
  const tiers: [number, number, number][] = [
    [1.5, 2.2, 1.9],
    [1.2, 2.0, 3.0],
    [0.9, 1.8, 4.0],
    [0.55, 1.6, 4.9],
  ];
  tiers.forEach(([r, h, y], i) => {
    parts.push(paint(place(new THREE.ConeGeometry(r, h, 7), [0, y, 0]), "#1f5430", i % 2 ? "#2e6c3a" : "#27603a", y - h / 2, y + h / 2));
  });
  return merge(parts);
}

interface TreeItem {
  x: number;
  y: number;
  z: number;
  s: number;
  ry: number;
}

function Trees({ geo, items, cast }: { geo: THREE.BufferGeometry; items: TreeItem[]; cast: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const material = useMemo(
    () => windify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true }), 0.14),
    []
  );
  useLayoutEffect(() => {
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    const r = mulberry32(items.length + 7);
    items.forEach((t, i) => {
      d.position.set(t.x, t.y - 0.1, t.z);
      d.rotation.set(0, t.ry, 0);
      d.scale.set(t.s, t.s * (0.9 + r() * 0.3), t.s);
      d.updateMatrix();
      ref.current.setMatrixAt(i, d.matrix);
      const k = 0.8 + r() * 0.3;
      c.setRGB(k * (0.92 + r() * 0.15), k, k * (0.85 + r() * 0.2));
      ref.current.setColorAt(i, c);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor!.needsUpdate = true;
  }, [items]);
  return <instancedMesh ref={ref} args={[geo, material, items.length]} castShadow={cast} receiveShadow={cast} frustumCulled={false} />;
}

const NEAR: [number, number, number, number][] = [
  // [x, z, scale, kind 0=oak 1=pine]
  [-72, -36, 1.5, 1], [-60, -38, 1.3, 0], [-50, -40, 1.6, 1], [-34, -38, 1.3, 1], [-22, -40, 1.5, 0],
  [-8, -37, 1.4, 1], [6, -40, 1.6, 1], [18, -38, 1.3, 0], [32, -40, 1.5, 1], [52, -39, 1.6, 0],
  [62, -36, 1.4, 1], [72, -34, 1.6, 1], [-66, -12, 1.5, 0], [-68, 8, 1.4, 1], [-62, 24, 1.6, 0],
  [66, -10, 1.5, 1], [68, 10, 1.4, 0], [64, 26, 1.6, 1], [-58, -22, 1.2, 0], [58, -22, 1.2, 1],
  [-32, 40, 1.4, 0], [-8, 41, 1.3, 1], [14, 42, 1.5, 0], [40, 41, 1.4, 1], [-45, 36, 1.5, 0],
  [48, 35, 1.5, 0], [12, 33, 1.1, 0], [-1, 25.5, 0.9, 0], [-56, 10, 1.1, 0], [59, 10, 1.1, 0],
  [-31.5, -33, 1.0, 0], [31.5, -33, 1.0, 0],
];

export function Forest() {
  const oak = useMemo(oakGeo, []);
  const pine = useMemo(pineGeo, []);
  const { nearOak, nearPine, farOak, farPine } = useMemo(() => {
    const mk = (x: number, z: number, s: number): TreeItem => ({ x, y: H(x, z), z, s, ry: ((x * 7 + z * 13) % 6.28) });
    const nearOak: TreeItem[] = [];
    const nearPine: TreeItem[] = [];
    NEAR.forEach(([x, z, s, k]) => (k ? nearPine : nearOak).push(mk(x, z, s)));
    const r = mulberry32(2024);
    const farOak: TreeItem[] = [];
    const farPine: TreeItem[] = [];
    let tries = 0;
    while (farOak.length + farPine.length < 700 && tries < 9000) {
      tries++;
      const x = (r() - 0.5) * 520;
      const z = -230 + r() * 330;
      if (Math.abs(x) < FLAT_X + 4 && z > FLAT_Z0 - 6 && z < FLAT_Z1 + 6) continue;
      const h = H(x, z);
      if (h > 27 || h < 0.4) continue;
      const slope = Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) / 6;
      if (slope > 0.9) continue;
      if (fbm(x * 0.02 + 5, z * 0.02 + 9, 3) < 0.46) continue;
      const pineBias = smoothstep(3, 14, h);
      const it = mk(x, z, 1.0 + r() * 1.1);
      (r() < 0.25 + pineBias * 0.65 ? farPine : farOak).push(it);
    }
    return { nearOak, nearPine, farOak, farPine };
  }, []);
  return (
    <group>
      <Trees geo={oak} items={nearOak} cast />
      <Trees geo={pine} items={nearPine} cast />
      <Trees geo={oak} items={farOak} cast={false} />
      <Trees geo={pine} items={farPine} cast={false} />
    </group>
  );
}

/* ---------------- grama alta + flores ---------------- */
function tuftGeo() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    parts.push(place(leafGeo(0.4 + (i % 3) * 0.08, 0.07, 0.6, 2, 0.1, "#3b7a2c", "#93c44e"), [0, 0, 0], [0, i * 1.05, 0.15 + (i % 2) * 0.2]));
  }
  return merge(parts);
}
function flowerGeo() {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(new THREE.CylinderGeometry(0.01, 0.014, 0.34, 3), [0, 0.17, 0]), "#4d8a35"));
  for (let i = 0; i < 5; i++) {
    parts.push(paint(place(new THREE.SphereGeometry(0.05, 4, 3), [Math.cos(i * 1.256) * 0.05, 0.36, Math.sin(i * 1.256) * 0.05], [0, 0, 0], [1, 0.45, 1]), "#ffffff"));
  }
  parts.push(paint(place(new THREE.SphereGeometry(0.03, 4, 3), [0, 0.375, 0]), "#f2c230"));
  return merge(parts);
}

const PAL = ["#ffffff", "#ffd23f", "#ff7ab6", "#b78cff", "#ff8a3d", "#fff3a0"];

function Scatter({ geo, count, seed, stiff, colored, scale }: { geo: THREE.BufferGeometry; count: number; seed: number; stiff: number; colored: boolean; scale: [number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const material = useMemo(() => windify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), stiff), [stiff]);
  const items = useMemo(() => {
    const r = mulberry32(seed);
    const out: { x: number; z: number; s: number; ry: number; c: string }[] = [];
    let tries = 0;
    while (out.length < count && tries < count * 20) {
      tries++;
      const x = (r() - 0.5) * 230;
      const z = -50 + r() * 125;
      if (Math.abs(x) < 31 && z > -20 && z < 20) continue; // lavoura
      if (Math.abs(z - 21.6) < 2.4) continue; // estrada
      if (Math.abs(Math.abs(x) - 31.5) < 2.2 && z < 22) continue; // acessos
      if (((x - 3) / 8.5) ** 2 + ((z - 30) / 5.4) ** 2 < 1) continue; // lagoa
      if (Math.abs(x + 47) < 9 && z < -20) continue;
      if (Math.abs(x - 44) < 8 && z < -20) continue;
      out.push({ x, z, s: scale[0] + r() * (scale[1] - scale[0]), ry: r() * 6.28, c: PAL[Math.floor(r() * PAL.length)] });
    }
    return out;
  }, [count, seed, scale]);
  useLayoutEffect(() => {
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    items.forEach((t, i) => {
      d.position.set(t.x, H(t.x, t.z), t.z);
      d.rotation.set(0, t.ry, 0);
      d.scale.setScalar(t.s);
      d.updateMatrix();
      ref.current.setMatrixAt(i, d.matrix);
      if (colored) c.set(t.c);
      else c.setScalar(0.85 + (t.ry % 1) * 0.2);
      ref.current.setColorAt(i, c);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor!.needsUpdate = true;
  }, [items, colored]);
  return <instancedMesh ref={ref} args={[geo, material, items.length]} frustumCulled={false} />;
}

export function Meadow() {
  const tuft = useMemo(tuftGeo, []);
  const flower = useMemo(flowerGeo, []);
  return (
    <group>
      <Scatter geo={tuft} count={900} seed={5} stiff={1.6} colored={false} scale={[0.8, 1.7]} />
      <Scatter geo={flower} count={260} seed={6} stiff={1.6} colored scale={[0.9, 1.5]} />
    </group>
  );
}

/* ---------------- lagoa ---------------- */
export const POND: [number, number, number, number] = [3, 30, 7, 4.2];

export function Pond() {
  const [cx, cz, rx, rz] = POND;
  const water = useRef<THREE.MeshStandardMaterial>(null!);
  const reeds = useRef<THREE.InstancedMesh>(null!);
  const stones = useRef<THREE.InstancedMesh>(null!);
  const reedGeo = useMemo(() => {
    const parts = [
      paint(place(new THREE.CylinderGeometry(0.012, 0.016, 1.3, 3), [0, 0.65, 0]), "#5e8a38", "#86ad4a", 0, 1.3),
      paint(place(new THREE.CylinderGeometry(0.04, 0.04, 0.26, 5), [0, 1.2, 0]), "#5b3a22"),
      place(leafGeo(0.9, 0.06, 0.5, 2, 0.1, "#4d7d2d", "#86ad4a"), [0, 0.1, 0], [0, 0.5, 0.7]),
      place(leafGeo(0.9, 0.06, 0.5, 2, 0.1, "#4d7d2d", "#86ad4a"), [0, 0.1, 0], [0, 3.6, 0.7]),
    ];
    return merge(parts);
  }, []);
  const reedMat = useMemo(() => windify(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), 1.5), []);

  useLayoutEffect(() => {
    const r = mulberry32(31);
    const d = new THREE.Object3D();
    const nR = 60;
    for (let i = 0; i < nR; i++) {
      const a = r() * Math.PI * 2;
      const k = 1.0 + r() * 0.16;
      d.position.set(cx + Math.cos(a) * rx * k, 0.03, cz + Math.sin(a) * rz * k);
      d.rotation.set(0, r() * 6, 0);
      d.scale.setScalar(0.7 + r() * 0.7);
      d.updateMatrix();
      reeds.current.setMatrixAt(i, d.matrix);
    }
    reeds.current.instanceMatrix.needsUpdate = true;
    const nS = 26;
    for (let i = 0; i < nS; i++) {
      const a = (i / nS) * Math.PI * 2 + r() * 0.2;
      const k = 1.08 + r() * 0.1;
      d.position.set(cx + Math.cos(a) * rx * k, 0.08, cz + Math.sin(a) * rz * k);
      d.rotation.set(r(), r(), r());
      d.scale.set(0.2 + r() * 0.25, 0.14 + r() * 0.12, 0.2 + r() * 0.25);
      d.updateMatrix();
      stones.current.setMatrixAt(i, d.matrix);
      const c = new THREE.Color().setScalar(0.5 + r() * 0.3);
      stones.current.setColorAt(i, c);
    }
    stones.current.instanceMatrix.needsUpdate = true;
    stones.current.instanceColor!.needsUpdate = true;
  }, [cx, cz, rx, rz]);

  useFrame(() => {
    const k = 0.25 + 0.75 * env.daylight;
    const dull = 1 - env.storm * 0.35;
    water.current.color.setRGB(0.16 * k * dull, 0.38 * k * dull, 0.5 * k * dull);
    water.current.emissive.setRGB(0.0, 0.015 * (1 - k), 0.03 * (1 - k));
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.035, cz]} scale={[rx + 1.1, rz + 1.1, 1]} receiveShadow>
        <circleGeometry args={[1, 40]} />
        <meshStandardMaterial color="#6a5236" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.06, cz]} scale={[rx, rz, 1]} receiveShadow>
        <circleGeometry args={[1, 40]} />
        <meshStandardMaterial ref={water} color="#2a6a85" roughness={0.08} metalness={0.25} transparent opacity={0.93} />
      </mesh>
      <instancedMesh ref={reeds} args={[reedGeo, reedMat, 60]} frustumCulled={false} />
      <instancedMesh ref={stones} args={[new THREE.IcosahedronGeometry(1, 0), mat("#ffffff", 1), 26]} castShadow frustumCulled={false} />
    </group>
  );
}

/* ---------------- lama do chiqueiro ---------------- */
export function MudPatch({ position, r }: { position: [number, number, number]; r: [number, number] }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[position[0], 0.04, position[2]]} scale={[r[0], r[1], 1]} receiveShadow>
      <circleGeometry args={[1, 24]} />
      <meshStandardMaterial color="#5a4129" roughness={0.6} />
    </mesh>
  );
}

/* ---------------- borboletas + pássaros ---------------- */
function Butterfly({ seed }: { seed: number }) {
  const g = useRef<THREE.Group>(null!);
  const wl = useRef<THREE.Group>(null!);
  const wr = useRef<THREE.Group>(null!);
  const c = ["#ff8fc8", "#ffd166", "#9ad7ff", "#ffffff"][seed % 4];
  useFrame((st) => {
    const t = st.clock.elapsedTime + seed * 17;
    g.current.position.set(Math.sin(t * 0.21) * 22, 1.4 + Math.sin(t * 0.9) * 0.5, -4 + Math.sin(t * 0.33 + 1) * 13);
    const vx = Math.cos(t * 0.21) * 0.21 * 22;
    const vz = Math.cos(t * 0.33 + 1) * 0.33 * 13;
    g.current.rotation.y = Math.atan2(vx, vz);
    const f = Math.sin(t * 15);
    wl.current.rotation.z = 0.3 + f * 0.7;
    wr.current.rotation.z = -(0.3 + f * 0.7);
  });
  return (
    <group ref={g}>
      <mesh geometry={box(0.04, 0.04, 0.2)} material={mat("#222222")} />
      <group ref={wl}>
        <mesh position={[0.1, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.2, 0.15]} />
          <meshBasicMaterial color={c} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={wr}>
        <mesh position={[-0.1, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.2, 0.15]} />
          <meshBasicMaterial color={c} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

function Bird({ seed }: { seed: number }) {
  const g = useRef<THREE.Group>(null!);
  const wl = useRef<THREE.Mesh>(null!);
  const wr = useRef<THREE.Mesh>(null!);
  const R = 38 + seed * 9;
  const sp = 0.09 + (seed % 3) * 0.02;
  useFrame((st) => {
    const t = st.clock.elapsedTime * sp + seed * 2.1;
    g.current.position.set(Math.cos(t) * R, 22 + seed * 2.5 + Math.sin(t * 3) * 1.2, -18 + Math.sin(t) * R * 0.6);
    g.current.rotation.y = Math.atan2(-Math.sin(t), Math.cos(t) * 0.6);
    g.current.rotation.z = -0.25;
    const f = Math.sin(st.clock.elapsedTime * (7 + seed) + seed);
    wl.current.rotation.z = f * 0.7;
    wr.current.rotation.z = -f * 0.7;
  });
  return (
    <group ref={g} scale={1.8}>
      <mesh geometry={box(0.12, 0.1, 0.4)} material={mat("#2b2b30")} />
      <mesh position={[0, 0, 0.26]} geometry={new THREE.ConeGeometry(0.04, 0.12, 4)} rotation={[Math.PI / 2, 0, 0]} material={mat("#d9a030")} />
      <mesh ref={wl} position={[0.3, 0.02, 0]} geometry={box(0.6, 0.02, 0.22)} material={mat("#3b3b42")} />
      <mesh ref={wr} position={[-0.3, 0.02, 0]} geometry={box(0.6, 0.02, 0.22)} material={mat("#3b3b42")} />
    </group>
  );
}

export function Critters() {
  const day = useRef<THREE.Group>(null!);
  const birds = useRef<THREE.Group>(null!);
  const flies = useRef<THREE.Group>(null!);
  useFrame(() => {
    day.current.visible = env.wet < 0.15 && env.dark < 0.4 && env.wind < 0.6 && env.snow < 0.1 && env.fog < 0.5;
    birds.current.visible = env.storm < 0.5 && env.dark < 0.6 && env.fog < 0.6;
    flies.current.visible = env.dark > 0.65 && env.wet < 0.2 && env.snow < 0.1;
  });
  return (
    <>
      <group ref={day}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Butterfly key={i} seed={i} />
        ))}
      </group>
      <group ref={birds}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Bird key={i} seed={i} />
        ))}
      </group>
      <group ref={flies} position={[0, 1.3, -2]}>
        <Sparkles count={70} scale={[62, 2.4, 36]} size={3.2} speed={0.35} color="#e6ff98" opacity={0.85} />
      </group>
    </>
  );
}
