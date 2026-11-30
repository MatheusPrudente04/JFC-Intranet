"use client";
import * as THREE from "three";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BARN, COOP, HOUSE, PASTURE, SHELTER, WINDMILL } from "./layout";
import { fx } from "./fx";
import { clamp } from "./terrain";
import { paint, place, merge } from "./geo";
import { patch, plankTexture, roofTexture, noiseTexture, radialTexture } from "./materials";

/* ---------------- materiais compartilhados ---------------- */
let _m: ReturnType<typeof build> | null = null;
function build() {
  const std = (o: THREE.MeshStandardMaterialParameters, snow?: number) => {
    const m = new THREE.MeshStandardMaterial(o);
    return snow !== undefined ? patch(m, { snow }) : m;
  };
  const wallTex = (rx: number) => {
    const t = plankTexture("#9c3027", rx, 1);
    return t;
  };
  return {
    barnX: std({ map: wallTex(14), roughness: 0.9 }, 0.2),
    barnZ: std({ map: wallTex(9), roughness: 0.9 }, 0.2),
    barnCap: std({ map: plankTexture("#9c3027", 1, 1), roughness: 0.9 }, 0.2),
    barnRoof: std({ map: roofTexture("#5b626c", 0.25, 0.25, 8), roughness: 0.55, metalness: 0.35 }, 1),
    houseRoof: std({ map: roofTexture("#7b392b", 0.3, 0.3, 8), roughness: 0.8 }, 1),
    barnDoor: std({ map: plankTexture("#b13a2e", 2, 1), roughness: 0.85 }, 0.2),
    white: std({ color: "#ece7da", roughness: 0.8 }, 0.5),
    siding: std({ color: "#e8dfc9", map: noiseTexture(3, 1.5, 0.85, 0.1), roughness: 0.85 }, 0.3),
    wood: std({ color: "#7a5a3c", roughness: 0.95 }, 0.6),
    darkWood: std({ color: "#4e3622", roughness: 0.95 }, 0.5),
    stone: std({ color: "#8a8680", map: noiseTexture(2, 2, 0.6, 0.4), roughness: 1 }, 0.7),
    brick: std({ color: "#8b5a45", map: noiseTexture(2, 3, 0.6, 0.4), roughness: 0.95 }, 0.7),
    metal: std({ color: "#b8c1c8", roughness: 0.42, metalness: 0.6 }, 0.8),
    metalDark: std({ color: "#7e8890", roughness: 0.5, metalness: 0.6 }, 0.6),
    green: std({ color: "#3d6a3c", roughness: 0.8 }, 0.5),
    black: std({ color: "#1a1612", roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: "#90b6c9", emissive: "#ffc46b", emissiveIntensity: 0, roughness: 0.15, metalness: 0.4 }),
    bulb: new THREE.MeshStandardMaterial({ color: "#fff2c6", emissive: "#ffd98a", emissiveIntensity: 0 }),
    fence: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { snow: 0.7 }),
    hay: patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { snow: 0.9 }),
    cloth: std({ color: "#b9402f", roughness: 1 }),
    straw: std({ color: "#d9bf64", roughness: 1 }),
    water: std({ color: "#3b7787", roughness: 0.1, metalness: 0.2 }),
  };
}
export const getMats = () => (_m ??= build());

const bx = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function Box({ s, p, m, r, cast = true }: { s: [number, number, number]; p: [number, number, number]; m: THREE.Material; r?: [number, number, number]; cast?: boolean }) {
  return (
    <mesh position={p} rotation={r} material={m} castShadow={cast} receiveShadow>
      <boxGeometry args={s} />
    </mesh>
  );
}

const glowLevel = () => clamp(Math.max(fx.s.night, fx.s.dark * 0.6 * (1 - fx.s.night * 0.0)) * (fx.s.day > 0.4 && fx.s.dark < 0.5 ? 0 : 1));

/** Luz de janelas + postes (acende à noite / em tempestade) */
export function NightLights() {
  const L1 = useRef<THREE.PointLight>(null!);
  const L2 = useRef<THREE.PointLight>(null!);
  useFrame(() => {
    const m = getMats();
    const g = glowLevel();
    m.glass.emissiveIntensity = g * 1.6;
    m.bulb.emissiveIntensity = g * 3;
    L1.current.intensity = g * 28;
    L2.current.intensity = g * 22;
  });
  return (
    <>
      <pointLight ref={L1} position={[BARN.x - 3.5, 4.5, BARN.z + 9]} color="#ffc878" distance={26} decay={2} intensity={0} />
      <pointLight ref={L2} position={[HOUSE.x, 3.2, HOUSE.z + 7]} color="#ffc878" distance={22} decay={2} intensity={0} />
    </>
  );
}

/* ============================ CELEIRO + SILOS ============================ */
export function Barn() {
  const m = getMats();
  const roofGeo = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(-4.8, 4.9);
    sh.lineTo(-3.45, 7.2);
    sh.lineTo(0, 8.9);
    sh.lineTo(3.45, 7.2);
    sh.lineTo(4.8, 4.9);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 14.8, bevelEnabled: false });
    g.translate(0, 0, -7.4);
    return g;
  }, []);
  const bales = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const round = (x: number, z: number) => {
      const g = new THREE.CylinderGeometry(0.7, 0.7, 1.15, 18);
      paint(g, (px, py, pz) => new THREE.Color().setRGB(0.85, 0.72, 0.33).multiplyScalar(0.88 + 0.12 * Math.sin(Math.atan2(pz, px) * 24 + py * 6)));
      place(g, [x, 0.7, z], [0, 0, Math.PI / 2]);
      parts.push(g);
    };
    round(-8.2, 4.5);
    round(-8.1, 6.0);
    round(-8.0, 5.2);
    const sq = (x: number, y: number, z: number, r = 0) => {
      const g = new THREE.BoxGeometry(0.9, 0.45, 0.45);
      paint(g, (px) => new THREE.Color().setRGB(0.8, 0.66, 0.3).multiplyScalar(0.9 + 0.1 * Math.sin(px * 30)));
      place(g, [x, y, z], [0, r, 0]);
      parts.push(g);
    };
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) sq(6.3 + i * 0.1, 0.23 + i * 0.45, 7.2 + j * 0.95 + i * 0.45, Math.PI / 2);
    return merge(parts);
  }, []);
  return (
    <group position={[BARN.x, 0, BARN.z]}>
      {/* fundação + paredes */}
      <Box s={[9.3, 0.5, 14.3]} p={[0, 0.25, 0]} m={m.stone} />
      <mesh position={[0, 2.5, 0]} castShadow receiveShadow material={[m.barnX, m.barnX, m.barnCap, m.barnCap, m.barnZ, m.barnZ]}>
        <boxGeometry args={[9, 5, 14]} />
      </mesh>
      {/* telhado gambrel */}
      <mesh geometry={roofGeo} material={[m.barnCap, m.barnRoof]} castShadow receiveShadow />
      {/* quinas brancas */}
      {[-4.5, 4.5].flatMap((x) => [-7, 7].map((z) => <Box key={`${x}${z}`} s={[0.22, 5, 0.22]} p={[x, 2.5, z]} m={m.white} />))}
      {/* portão frontal */}
      <Box s={[4.6, 4.2, 0.1]} p={[0, 2.1, 7.02]} m={m.darkWood} cast={false} />
      {[-1.15, 1.15].map((x) => (
        <group key={x} position={[x, 2.1, 7.1]}>
          <Box s={[2.2, 4, 0.12]} p={[0, 0, 0]} m={m.barnDoor} />
          <Box s={[2.2, 0.16, 0.16]} p={[0, 1.95, 0.05]} m={m.white} />
          <Box s={[2.2, 0.16, 0.16]} p={[0, -1.95, 0.05]} m={m.white} />
          <Box s={[0.16, 4, 0.16]} p={[-1.08, 0, 0.05]} m={m.white} />
          <Box s={[0.16, 4, 0.16]} p={[1.08, 0, 0.05]} m={m.white} />
          <Box s={[0.14, 4.6, 0.14]} p={[0, 0, 0.06]} r={[0, 0, 0.88]} m={m.white} />
          <Box s={[0.14, 4.6, 0.14]} p={[0, 0, 0.06]} r={[0, 0, -0.88]} m={m.white} />
        </group>
      ))}
      <Box s={[5, 0.2, 0.2]} p={[0, 4.35, 7.12]} m={m.metalDark} />
      {/* janela do palheiro */}
      <Box s={[1.7, 1.7, 0.1]} p={[0, 6.7, 7.38]} m={m.black} cast={false} />
      <Box s={[2, 0.14, 0.2]} p={[0, 7.6, 7.4]} m={m.white} />
      <Box s={[2, 0.14, 0.2]} p={[0, 5.8, 7.4]} m={m.white} />
      <Box s={[0.14, 1.9, 0.2]} p={[-0.93, 6.7, 7.4]} m={m.white} />
      <Box s={[0.14, 1.9, 0.2]} p={[0.93, 6.7, 7.4]} m={m.white} />
      <Box s={[0.1, 0.1, 0.9]} p={[0, 8.1, 7.7]} m={m.metalDark} />
      {/* janelas laterais */}
      {[-4.52, 4.52].flatMap((x) =>
        [-4, 0, 4].map((z) => (
          <group key={`${x}${z}`} position={[x, 3.1, z]}>
            <Box s={[0.1, 1, 1.1]} p={[0, 0, 0]} m={m.glass} cast={false} />
            <Box s={[0.14, 1.2, 0.12]} p={[0, 0, 0.6]} m={m.white} cast={false} />
            <Box s={[0.14, 1.2, 0.12]} p={[0, 0, -0.6]} m={m.white} cast={false} />
            <Box s={[0.14, 0.12, 1.3]} p={[0, 0.6, 0]} m={m.white} cast={false} />
            <Box s={[0.14, 0.12, 1.3]} p={[0, -0.6, 0]} m={m.white} cast={false} />
          </group>
        )),
      )}
      {/* lâmpada na porta */}
      <mesh position={[-3.2, 4.4, 7.3]} material={m.bulb}>
        <sphereGeometry args={[0.16, 8, 6]} />
      </mesh>
      {/* silos */}
      {[-1.9, 2.1].map((z, i) => (
        <group key={i} position={[8, 0, z]}>
          <mesh position={[0, 5, 0]} castShadow receiveShadow material={m.metal}>
            <cylinderGeometry args={[1.7, 1.7, 10, 28]} />
          </mesh>
          {Array.from({ length: 8 }, (_, k) => (
            <mesh key={k} position={[0, 1 + k * 1.25, 0]} rotation-x={Math.PI / 2} material={m.metalDark}>
              <torusGeometry args={[1.71, 0.045, 6, 28]} />
            </mesh>
          ))}
          <mesh position={[0, 10, 0]} castShadow material={m.metalDark}>
            <sphereGeometry args={[1.7, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <Box s={[0.5, 0.4, 0.5]} p={[0, 11.7, 0]} m={m.metalDark} />
          <Box s={[0.08, 10.5, 0.5]} p={[1.75, 5.3, 0]} m={m.metalDark} />
          <Box s={[0.5, 0.08, 0.5]} p={[1.9, 11, 0]} m={m.metalDark} />
        </group>
      ))}
      <Box s={[1, 0.25, 8]} p={[8, 5.4, 0.1]} m={m.metalDark} />
      {/* fardos */}
      <mesh geometry={bales} material={m.hay} castShadow receiveShadow />
    </group>
  );
}

/* ============================ CASA ============================ */
export function House() {
  const m = getMats();
  const roofGeo = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(-3.9, 3.3);
    sh.lineTo(0, 5.9);
    sh.lineTo(3.9, 3.3);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 11.2, bevelEnabled: false });
    g.translate(0, 0, -5.6);
    g.rotateY(-Math.PI / 2);
    return g;
  }, []);
  return (
    <group position={[HOUSE.x, 0, HOUSE.z]}>
      <Box s={[10.3, 0.5, 6.9]} p={[0, 0.25, 0]} m={m.stone} />
      <Box s={[10, 3.2, 6.6]} p={[0, 1.9, 0]} m={m.siding} />
      <mesh geometry={roofGeo} material={[m.siding, m.houseRoof]} castShadow receiveShadow />
      <Box s={[0.75, 2.6, 0.75]} p={[2.8, 5.0, -1]} m={m.brick} />
      <Box s={[0.95, 0.15, 0.95]} p={[2.8, 6.35, -1]} m={m.stone} />
      {/* porta */}
      <Box s={[1.2, 2.2, 0.12]} p={[0, 1.6, 3.32]} m={m.darkWood} cast={false} />
      <Box s={[1.5, 0.15, 0.2]} p={[0, 2.78, 3.34]} m={m.white} cast={false} />
      <Box s={[0.15, 2.4, 0.2]} p={[-0.7, 1.6, 3.34]} m={m.white} cast={false} />
      <Box s={[0.15, 2.4, 0.2]} p={[0.7, 1.6, 3.34]} m={m.white} cast={false} />
      {/* janelas */}
      {[-3.3, 3.3].map((x) => (
        <group key={x} position={[x, 2.1, 3.32]}>
          <Box s={[1.25, 1.35, 0.1]} p={[0, 0, 0]} m={m.glass} cast={false} />
          <Box s={[1.45, 0.12, 0.16]} p={[0, 0.72, 0.03]} m={m.white} cast={false} />
          <Box s={[1.45, 0.12, 0.16]} p={[0, -0.72, 0.03]} m={m.white} cast={false} />
          <Box s={[0.1, 1.4, 0.16]} p={[0, 0, 0.03]} m={m.white} cast={false} />
          <Box s={[1.3, 0.08, 0.16]} p={[0, 0, 0.03]} m={m.white} cast={false} />
          <Box s={[0.4, 1.4, 0.08]} p={[-0.9, 0, 0.02]} m={m.green} cast={false} />
          <Box s={[0.4, 1.4, 0.08]} p={[0.9, 0, 0.02]} m={m.green} cast={false} />
        </group>
      ))}
      {[-5.02, 5.02].flatMap((x) =>
        [-1.3, 1.6].map((z) => (
          <group key={`${x}${z}`} position={[x, 2.1, z]}>
            <Box s={[0.1, 1.3, 1.1]} p={[0, 0, 0]} m={m.glass} cast={false} />
            <Box s={[0.14, 1.5, 0.1]} p={[0, 0, 0.6]} m={m.white} cast={false} />
            <Box s={[0.14, 1.5, 0.1]} p={[0, 0, -0.6]} m={m.white} cast={false} />
          </group>
        )),
      )}
      {/* varanda */}
      <Box s={[4.6, 0.2, 2.3]} p={[0, 0.5, 4.5]} m={m.wood} />
      <Box s={[2, 0.15, 0.6]} p={[0, 0.25, 5.9]} m={m.wood} />
      <Box s={[5.2, 0.14, 2.8]} p={[0, 3.5, 4.5]} m={m.houseRoof} r={[0.12, 0, 0]} />
      {[-2.2, 2.2].map((x) => (
        <Box key={x} s={[0.14, 3, 0.14]} p={[x, 2, 5.5]} m={m.white} />
      ))}
      <mesh position={[0.9, 3.0, 5.5]} material={m.bulb}>
        <sphereGeometry args={[0.13, 8, 6]} />
      </mesh>
    </group>
  );
}

/* ============================ CATA-VENTO (bomba d'água) ============================ */
export function WindPump() {
  const m = getMats();
  const head = useRef<THREE.Group>(null!);
  const wheel = useRef<THREE.Group>(null!);
  const tower = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const len = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(r, r, len, 5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      g.applyQuaternion(q);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      g.translate(mid.x, mid.y, mid.z);
      parts.push(paint(g, "#8f99a1"));
    };
    const H = 10;
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    const at = (c: number[], y: number) => {
      const k = 1.25 - (y / H) * 0.85;
      return new THREE.Vector3(c[0] * k, y, c[1] * k);
    };
    for (const c of corners) bar(at(c, 0), at(c, H), 0.07);
    for (let y = 0; y < H; y += 2) {
      for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        bar(at(a, y), at(b, y), 0.035);
        bar(at(a, y), at(b, y + 2), 0.03);
        bar(at(b, y), at(a, y + 2), 0.03);
      }
    }
    return merge(parts);
  }, []);
  const blades = useMemo(() => {
    const P: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 20; i++) {
      const g = new THREE.BoxGeometry(0.34, 1.35, 0.03);
      paint(g, "#c9d0d6");
      place(g, [0, 1.35, 0], [0.35, 0, 0]);
      place(g, [0, 0, 0], [0, 0, (i / 20) * Math.PI * 2]);
      P.push(g);
    }
    const ring = paint(new THREE.TorusGeometry(1.0, 0.03, 4, 24), "#8f99a1");
    P.push(ring);
    return merge(P);
  }, []);
  const metalV = useMemo(() => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 }), { snow: 0.6 }), []);
  useFrame((_, dt) => {
    const s = fx.s;
    wheel.current.rotation.z -= Math.min(dt, 0.1) * (0.5 + s.wind * 7);
    const target = -s.windDir - Math.PI / 2;
    const d = ((target - head.current.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    head.current.rotation.y += d * 0.02;
  });
  return (
    <group position={[WINDMILL.x, 0, WINDMILL.z]}>
      <mesh geometry={tower} material={metalV} castShadow />
      <group ref={head} position={[0, 10.3, 0]}>
        <Box s={[0.35, 0.35, 1]} p={[0, 0, 0.1]} m={m.metalDark} />
        <group ref={wheel} position={[0, 0, 0.7]}>
          <mesh geometry={blades} material={metalV} castShadow />
        </group>
        <Box s={[0.08, 0.08, 3.4]} p={[0, 0, -1.7]} m={m.metalDark} />
        <Box s={[0.04, 1.1, 1.3]} p={[0, 0.2, -3.2]} m={m.metal} />
      </group>
      <mesh position={[1.4, 0.4, 1.6]} castShadow receiveShadow material={m.wood}>
        <boxGeometry args={[2.2, 0.8, 0.9]} />
      </mesh>
      <mesh position={[1.4, 0.78, 1.6]} rotation-x={-Math.PI / 2} material={m.water}>
        <planeGeometry args={[2, 0.7]} />
      </mesh>
    </group>
  );
}

/* ============================ GALINHEIRO ============================ */
export function Coop() {
  const m = getMats();
  return (
    <group position={[COOP.x, 0, COOP.z]} rotation-y={0.2}>
      <Box s={[2.8, 0.6, 2.2]} p={[0, 0.3 + 0.3, 0]} m={m.darkWood} />
      <Box s={[2.8, 1.5, 2.2]} p={[0, 1.35, 0]} m={m.barnDoor} />
      <Box s={[3.2, 0.12, 2.8]} p={[0, 2.3, 0.2]} m={m.houseRoof} r={[0.25, 0, 0]} />
      <Box s={[0.6, 0.7, 0.1]} p={[0, 1.0, 1.12]} m={m.black} cast={false} />
      <Box s={[0.5, 1.2, 0.05]} p={[0, 0.5, 1.7]} m={m.wood} r={[-0.55, 0, 0]} />
      {[-1.1, 1.1].map((x) => (
        <Box key={x} s={[0.1, 0.9, 0.1]} p={[x, 0.45, 1.8]} m={m.wood} />
      ))}
    </group>
  );
}

/* ============================ ABRIGO NO PASTO + BEBEDOURO ============================ */
export function Shelter() {
  const m = getMats();
  return (
    <group position={[SHELTER.x, 0, SHELTER.z]}>
      {[-3.5, 3.5].flatMap((x) => [-1.8, 1.8].map((z) => <Box key={`${x}${z}`} s={[0.22, 3, 0.22]} p={[x, 1.5, z]} m={m.wood} />))}
      <Box s={[8.4, 0.14, 4.6]} p={[0, 3.2, 0]} m={m.barnRoof} r={[0.08, 0, 0]} />
      <Box s={[7.4, 2.8, 0.15]} p={[0, 1.5, -1.9]} m={m.barnCap} />
      <Box s={[2.6, 0.5, 1.2]} p={[2, 0.25, -1]} m={m.straw} />
      <Box s={[2, 0.45, 0.65]} p={[-6, 0.25, 4]} m={m.wood} />
      <Box s={[1.8, 0.04, 0.5]} p={[-6, 0.47, 4]} m={m.water} cast={false} />
    </group>
  );
}

/* ============================ CERCAS ============================ */
function fenceGeo(pts: [number, number][], closed: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const n = closed ? pts.length : pts.length - 1;
  const post = (x: number, z: number, k: number) => {
    const g = new THREE.BoxGeometry(0.14, 1.25, 0.14);
    paint(g, new THREE.Color().setRGB(0.5, 0.38, 0.26).multiplyScalar(0.85 + (k % 5) * 0.06));
    place(g, [x, 0.6, z], [0, 0, 0]);
    parts.push(g);
  };
  let k = 0;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const cnt = Math.max(1, Math.round(len / 2.5));
    const ang = Math.atan2(-(z1 - z0), x1 - x0);
    for (let j = 0; j < cnt; j++) post(x0 + ((x1 - x0) * j) / cnt, z0 + ((z1 - z0) * j) / cnt, k++);
    for (const y of [0.45, 0.95]) {
      const g = new THREE.BoxGeometry(len, 0.09, 0.05);
      paint(g, new THREE.Color().setRGB(0.55, 0.42, 0.29));
      place(g, [(x0 + x1) / 2, y, (z0 + z1) / 2], [0, ang, 0]);
      parts.push(g);
    }
  }
  if (!closed) post(pts[pts.length - 1][0], pts[pts.length - 1][1], k);
  return merge(parts);
}

export function Fences() {
  const m = getMats();
  const geos = useMemo(
    () => [
      fenceGeo(
        [
          [PASTURE.x0, PASTURE.z0],
          [PASTURE.x1, PASTURE.z0],
          [PASTURE.x1, PASTURE.z1],
          [PASTURE.x0, PASTURE.z1],
        ],
        true,
      ),
      fenceGeo(
        [
          [-9, 17.5],
          [-47.5, 17.5],
          [-47.5, -23.5],
          [-9, -23.5],
        ],
        false,
      ),
      fenceGeo(
        [
          [47.5, -23.5],
          [47.5, 17.5],
          [9, 17.5],
        ],
        false,
      ),
    ],
    [],
  );
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={m.fence} castShadow receiveShadow />
      ))}
    </group>
  );
}

/* ============================ ESPANTALHO ============================ */
export function Scarecrow({ x = -27, z = -13.5 }: { x?: number; z?: number }) {
  const m = getMats();
  const g = useRef<THREE.Group>(null!);
  useFrame((st) => {
    g.current.rotation.z = Math.sin(st.clock.elapsedTime * (1.2 + fx.s.wind * 3)) * (0.02 + fx.s.wind * 0.1);
    g.current.rotation.y = 0.3 + Math.sin(st.clock.elapsedTime * 0.5) * 0.05 * fx.s.wind;
  });
  return (
    <group position={[x, 0, z]}>
      <Box s={[0.1, 2.8, 0.1]} p={[0, 1.4, 0]} m={m.wood} />
      <group ref={g}>
        <Box s={[1.7, 0.09, 0.09]} p={[0, 2.0, 0]} m={m.wood} />
        <Box s={[0.6, 0.8, 0.3]} p={[0, 1.75, 0]} m={m.cloth} />
        {[-0.95, 0.95].map((s) => (
          <mesh key={s} position={[s, 1.95, 0]} rotation-z={s > 0 ? -0.2 : 0.2} material={m.straw}>
            <coneGeometry args={[0.1, 0.35, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 2.35, 0]} castShadow material={m.straw}>
          <sphereGeometry args={[0.2, 10, 8]} />
        </mesh>
        <mesh position={[0, 2.5, 0]} material={m.straw}>
          <cylinderGeometry args={[0.45, 0.45, 0.04, 14]} />
        </mesh>
        <mesh position={[0, 2.62, 0]} material={m.darkWood}>
          <cylinderGeometry args={[0.2, 0.24, 0.24, 12]} />
        </mesh>
      </group>
    </group>
  );
}

/* ============================ FUMAÇA DA CHAMINÉ ============================ */
export function ChimneySmoke() {
  const tex = useMemo(() => radialTexture("rgba(210,210,210,0.9)", "rgba(210,210,210,0)"), []);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const N = 9;
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const s = fx.s;
    const strength = clamp((26 - s.temp) / 12 + s.rain * 0.3 + 0.18);
    for (let i = 0; i < N; i++) {
      const sp = refs.current[i];
      if (!sp) continue;
      const u = (t * 0.16 + i / N) % 1;
      sp.position.set(
        HOUSE.x + 2.8 + Math.cos(s.windDir) * u * (2 + s.wind * 6) + Math.sin(i * 3) * 0.2,
        6.6 + u * 6,
        HOUSE.z - 1 + Math.sin(s.windDir) * u * (2 + s.wind * 6),
      );
      const sc = 0.8 + u * 3;
      sp.scale.set(sc, sc, 1);
      (sp.material as THREE.SpriteMaterial).opacity = Math.sin(u * Math.PI) * 0.45 * strength;
    }
  });
  return (
    <group>
      {Array.from({ length: N }, (_, i) => (
        <sprite key={i} ref={(el) => { refs.current[i] = el; }}>
          <spriteMaterial map={tex} transparent depthWrite={false} color="#cfcfcf" />
        </sprite>
      ))}
    </group>
  );
}
