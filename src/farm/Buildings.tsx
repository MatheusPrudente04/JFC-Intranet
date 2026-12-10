import * as THREE from "three";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { box, cyl, sph, cone, mat, metal, windowMat, env, clamp } from "./shared";
import { plankTexture } from "./terrain";

/* ============================================================
   CONSTRUÇÕES — celeiro, silo, casa, cata-vento, galinheiro, cercas
   ============================================================ */

const tex = {
  barn: null as THREE.CanvasTexture | null,
  house: null as THREE.CanvasTexture | null,
};
function barnMat() {
  if (!tex.barn) {
    tex.barn = plankTexture("#a3332a", "#6d201a");
    tex.barn.repeat.set(5, 1);
  }
  return new THREE.MeshStandardMaterial({ map: tex.barn, roughness: 0.9 });
}
function houseMat() {
  if (!tex.house) {
    tex.house = plankTexture("#efe6d2", "#c9bba0");
    tex.house.repeat.set(6, 1);
  }
  return new THREE.MeshStandardMaterial({ map: tex.house, roughness: 0.9 });
}

/** laje inclinada entre dois pontos do perfil (x,y) com profundidade d */
function Slab({ a, b, d, t = 0.16, color, y0 = 0 }: { a: [number, number]; b: [number, number]; d: number; t?: number; color: string; y0?: number }) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  let nx = -dy / len;
  let ny = dx / len;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const off = t / 2;
  return (
    <mesh
      castShadow
      receiveShadow
      position={[(a[0] + b[0]) / 2 + nx * off, y0 + (a[1] + b[1]) / 2 + ny * off, 0]}
      rotation={[0, 0, Math.atan2(dy, dx)]}
      geometry={box(len + 0.05, t, d)}
      material={mat(color, 0.8)}
    />
  );
}

function prism(points: [number, number][], depth: number) {
  const sh = new THREE.Shape(points.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function FarmSign({ position }: { position: [number, number, number] }) {
  const boardY = 17.5;
  const boardWidth = 21.5;
  const boardHeight = 10;
  const postHeight = boardY - boardHeight / 2;
  const logo = useTexture(`${import.meta.env.BASE_URL}logo_site_ok.png`);

  useLayoutEffect(() => {
    logo.colorSpace = THREE.SRGBColorSpace;
    logo.needsUpdate = true;
  }, [logo]);

  return (
    <group position={position} rotation={[0, 0.7, 0]}>
      <mesh position={[0, postHeight / 2, 0]} castShadow geometry={box(0.5, postHeight, 0.5)} material={mat("#5b3a22")} />
      <mesh position={[0, boardY, 0]} castShadow receiveShadow geometry={box(boardWidth, boardHeight, 0.36)} material={mat("#6d4528")} />
      <mesh position={[0, boardY, 0.2]} geometry={box(boardWidth - 0.6, boardHeight - 0.6, 0.04)}>
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, boardY, 0.23]}>
        <planeGeometry args={[12, 12 / (518.5 / 414.4)]} />
        <meshBasicMaterial map={logo} transparent side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ============================================================ CELEIRO */
export function Barn({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  const wall = useMemo(barnMat, []);
  const gable = useMemo(() => prism([[-4.5, 0], [4.5, 0], [4.5, 0.4], [3.0, 2.2], [0, 3.6], [-3.0, 2.2], [-4.5, 0.4]], 6.98), []);
  const white = "#f1ece0";
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh castShadow receiveShadow position={[0, 2.3, 0]} geometry={box(9, 4.6, 7)} material={wall} />
      <mesh castShadow position={[0, 4.6, 0]} geometry={gable} material={wall} />
      {/* telhado gambrel */}
      <group position={[0, 4.6, 0]}>
        <Slab a={[4.5, 0.4]} b={[3.0, 2.2]} d={7.8} color="#5b5550" />
        <Slab a={[3.0, 2.2]} b={[0, 3.6]} d={7.8} color="#5b5550" />
        <Slab a={[-4.5, 0.4]} b={[-3.0, 2.2]} d={7.8} color="#5b5550" />
        <Slab a={[-3.0, 2.2]} b={[0, 3.6]} d={7.8} color="#5b5550" />
        <mesh position={[0, 3.85, 0]} geometry={box(0.3, 0.12, 7.9)} material={mat("#44403c")} />
      </group>
      {/* quinas brancas */}
      {[[4.5, 3.5], [-4.5, 3.5], [4.5, -3.5], [-4.5, -3.5]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 2.3, z]} geometry={box(0.24, 4.62, 0.24)} material={mat(white)} />
      ))}
      <mesh position={[0, 0.1, 3.52]} geometry={box(9.1, 0.2, 0.06)} material={mat(white)} />
      {/* portão */}
      <mesh position={[0, 1.7, 3.53]} geometry={box(3.2, 3.4, 0.1)} material={mat(white)} />
      <mesh position={[0, 1.7, 3.58]} geometry={box(2.9, 3.1, 0.06)} material={mat("#7d2620")} />
      <mesh position={[0, 1.7, 3.64]} rotation={[0, 0, 0.74]} geometry={box(0.16, 4.1, 0.05)} material={mat(white)} />
      <mesh position={[0, 1.7, 3.64]} rotation={[0, 0, -0.74]} geometry={box(0.16, 4.1, 0.05)} material={mat(white)} />
      <mesh position={[0, 1.7, 3.64]} geometry={box(0.14, 3.1, 0.05)} material={mat(white)} />
      {/* porta do feno */}
      <mesh position={[0, 6.3, 3.52]} geometry={box(1.7, 1.7, 0.1)} material={mat(white)} />
      <mesh position={[0, 6.3, 3.57]} geometry={box(1.4, 1.4, 0.06)} material={mat("#2a1d16")} />
      <mesh position={[0, 6.05, 3.6]} geometry={box(1.2, 0.5, 0.04)} material={mat("#d9b45a")} />
      <mesh position={[0, 6.3, 3.62]} rotation={[0, 0, 0.78]} geometry={box(0.1, 2.0, 0.04)} material={mat(white)} />
      <mesh position={[0, 6.3, 3.62]} rotation={[0, 0, -0.78]} geometry={box(0.1, 2.0, 0.04)} material={mat(white)} />
      {/* janelas */}
      {[-3.4, 3.4].map((x) => (
        <group key={x}>
          <mesh position={[x, 2.6, 3.52]} geometry={box(0.95, 0.95, 0.08)} material={mat(white)} />
          <mesh position={[x, 2.6, 3.57]} geometry={box(0.75, 0.75, 0.05)} material={windowMat} />
        </group>
      ))}
    </group>
  );
}

/* ============================================================ SILO */
export function Silo({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 4.2, 0]} geometry={cyl(1.4, 1.4, 8.4, 20)} material={metal("#c4ccd1")} />
      {[1, 2.3, 3.6, 4.9, 6.2, 7.5].map((y) => (
        <mesh key={y} position={[0, y, 0]} geometry={cyl(1.44, 1.44, 0.08, 20)} material={metal("#9aa3a9")} />
      ))}
      <mesh castShadow position={[0, 8.4, 0]} geometry={new THREE.SphereGeometry(1.42, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)} material={metal("#a7b0b6")} />
      <mesh position={[0, 9.9, 0]} geometry={cone(0.2, 0.4, 6)} material={metal("#7e878d")} />
      <mesh position={[1.43, 4.0, 0]} geometry={box(0.06, 8, 0.4)} material={metal("#7e878d")} />
    </group>
  );
}

/* ============================================================ CASA + fumaça */
export function House({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  const wall = useMemo(houseMat, []);
  const gable = useMemo(() => prism([[-4.2, 0], [4.2, 0], [0, 2.7]], 5.96), []);
  const white = "#fbf8f0";
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh castShadow receiveShadow position={[0, 1.7, 0]} geometry={box(8, 3.4, 6)} material={wall} />
      <mesh position={[0, 0.12, 0]} geometry={box(8.2, 0.24, 6.2)} material={mat("#8d8478")} />
      <mesh castShadow position={[0, 3.4, 0]} geometry={gable} material={wall} />
      <group position={[0, 3.4, 0]}>
        <Slab a={[4.4, -0.1]} b={[0, 2.8]} d={6.9} t={0.2} color="#7a3a2a" />
        <Slab a={[-4.4, -0.1]} b={[0, 2.8]} d={6.9} t={0.2} color="#7a3a2a" />
      </group>
      <mesh castShadow position={[2.3, 5.0, -1.2]} geometry={box(0.75, 2.6, 0.75)} material={mat("#8a4a3a")} />
      <mesh position={[2.3, 6.35, -1.2]} geometry={box(0.9, 0.12, 0.9)} material={mat("#5a3a30")} />
      {/* porta */}
      <mesh position={[-1.4, 1.05, 3.03]} geometry={box(1.1, 2.1, 0.1)} material={mat("#5a3a22")} />
      <mesh position={[-1.1, 1.0, 3.1]} geometry={sph(0.04, 5, 4)} material={metal("#c9a040")} />
      {/* janelas frontais */}
      {[1.6, 3.0, -3.0].map((x) => (
        <group key={x}>
          <mesh position={[x, 2.0, 3.02]} geometry={box(1.25, 1.25, 0.08)} material={mat(white)} />
          <mesh position={[x, 2.0, 3.07]} geometry={box(1.05, 1.05, 0.05)} material={windowMat} />
          <mesh position={[x, 2.0, 3.1]} geometry={box(0.05, 1.05, 0.03)} material={mat(white)} />
          <mesh position={[x, 2.0, 3.1]} geometry={box(1.05, 0.05, 0.03)} material={mat(white)} />
          <mesh position={[x - 0.85, 2.0, 3.06]} geometry={box(0.4, 1.2, 0.05)} material={mat("#3f7a4a")} />
          <mesh position={[x + 0.85, 2.0, 3.06]} geometry={box(0.4, 1.2, 0.05)} material={mat("#3f7a4a")} />
        </group>
      ))}
      {/* varanda */}
      <mesh receiveShadow position={[0, 0.2, 4.0]} geometry={box(8.4, 0.2, 2)} material={mat("#a07a4c")} />
      <mesh castShadow position={[0, 3.0, 4.1]} rotation={[0.08, 0, 0]} geometry={box(8.8, 0.12, 2.5)} material={mat("#7a3a2a")} />
      {[-3.9, -1.3, 1.3, 3.9].map((x) => (
        <mesh key={x} castShadow position={[x, 1.6, 4.9]} geometry={box(0.14, 2.8, 0.14)} material={mat(white)} />
      ))}
      <mesh position={[0, 0.1, 5.2]} geometry={box(2.4, 0.14, 0.5)} material={mat("#8d8478")} />
      <Smoke position={[2.3, 6.5, -1.2]} />
    </group>
  );
}

function Smoke({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const N = 9;
  const d = useMemo(() => new THREE.Object3D(), []);
  const c = useMemo(() => new THREE.Color(), []);
  useLayoutEffect(() => {
    for (let i = 0; i < N; i++) ref.current.setColorAt(i, c.set("#ffffff"));
    ref.current.instanceColor!.needsUpdate = true;
  }, [c]);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    for (let i = 0; i < N; i++) {
      const age = ((t * 0.18 + i / N) % 1);
      const s = 0.25 + age * 1.5;
      const fade = age < 0.15 ? age / 0.15 : 1 - (age - 0.15) / 0.85;
      d.position.set(age * (1.5 + env.wind * 9), age * 5.5, Math.sin(age * 6 + i) * 0.3);
      d.scale.setScalar(s * Math.max(0.01, fade));
      d.updateMatrix();
      ref.current.setMatrixAt(i, d.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    const m = ref.current.material as THREE.MeshBasicMaterial;
    const b = clamp(0.35 + env.daylight * 0.6);
    m.color.setRGB(b, b, b);
  });
  return (
    <group position={position}>
      <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
        <sphereGeometry args={[0.45, 7, 6]} />
        <meshBasicMaterial transparent opacity={0.45} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/* ============================================================ MOINHO (bomba d'água) */
export function WindPump({ position }: { position: [number, number, number] }) {
  const wheel = useRef<THREE.Group>(null!);
  const legs = useMemo(() => {
    const out: { p: THREE.Vector3; q: THREE.Quaternion; len: number }[] = [];
    const beam = (a: THREE.Vector3, b: THREE.Vector3) => {
      const dir = b.clone().sub(a);
      const len = dir.length();
      out.push({
        p: a.clone().add(b).multiplyScalar(0.5),
        q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()),
        len,
      });
    };
    const H = 10;
    const base = 1.3;
    const top = 0.4;
    const corner = (s: number, t: number, h: number, r: number) => new THREE.Vector3(s * r, h, t * r);
    const sg: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    sg.forEach(([s, t]) => beam(corner(s, t, 0, base), corner(s, t, H, top)));
    [2.5, 5, 7.5].forEach((h) => {
      const r = base + (top - base) * (h / H);
      for (let i = 0; i < 4; i++) {
        const [s1, t1] = sg[i];
        const [s2, t2] = sg[(i + 1) % 4];
        beam(corner(s1, t1, h, r), corner(s2, t2, h, r));
      }
    });
    return out;
  }, []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    wheel.current.rotation.z -= dt * (0.25 + env.wind * 5.5);
  });

  return (
    <group position={position}>
      {legs.map((l, i) => (
        <mesh key={i} castShadow position={l.p} quaternion={l.q} geometry={box(0.09, l.len, 0.09)} material={metal("#8b9096")} />
      ))}
      <mesh position={[0, 10.1, 0]} geometry={box(1, 0.12, 1)} material={metal("#6e747a")} />
      <mesh position={[0, 10.5, 0]} geometry={box(0.35, 0.7, 0.9)} material={metal("#4f5a63")} />
      <mesh position={[0, 10.62, -1.7]} geometry={box(0.07, 0.07, 3.3)} material={metal("#6e747a")} />
      <mesh position={[0, 10.62, -3.2]} geometry={box(0.03, 1.3, 1.3)} material={metal("#b85a3a")} />
      <group ref={wheel} position={[0, 10.62, 0.6]}>
        {Array.from({ length: 18 }, (_, i) => (
          <group key={i} rotation={[0, 0, (i / 18) * Math.PI * 2]}>
            <mesh position={[0, 1.55, 0]} rotation={[0, 0.5, 0]} geometry={box(0.34, 1.5, 0.03)} material={metal("#c7ccd0")} />
            <mesh position={[0, 0.75, 0]} geometry={box(0.04, 1.5, 0.04)} material={metal("#7e858b")} />
          </group>
        ))}
        <mesh geometry={new THREE.TorusGeometry(1.0, 0.025, 4, 28)} material={metal("#7e858b")} />
        <mesh geometry={new THREE.TorusGeometry(2.2, 0.03, 4, 36)} material={metal("#7e858b")} />
        <mesh rotation={[Math.PI / 2, 0, 0]} geometry={cyl(0.14, 0.14, 0.4, 8)} material={metal("#4f5a63")} />
      </group>
      <mesh position={[0, 0.3, 1.8]} geometry={cyl(0.9, 0.9, 0.6, 14)} material={mat("#7b5a3a")} />
      <mesh position={[0, 0.57, 1.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.82, 14]} />
        <meshStandardMaterial color="#3d7d9a" roughness={0.1} metalness={0.2} />
      </mesh>
    </group>
  );
}

/* ============================================================ FENO */
export function HayBales({ position }: { position: [number, number, number] }) {
  const round = (x: number, z: number, r = 0) => (
    <mesh key={`${x}${z}`} castShadow position={[x, 0.62, z]} rotation={[0, r, Math.PI / 2]} geometry={cyl(0.65, 0.65, 1.2, 14)} material={mat("#d6b05a", 1)} />
  );
  return (
    <group position={position}>
      {round(0, 0, 0.3)}
      {round(1.6, 0.5, -0.4)}
      {round(0.4, 1.7, 0.1)}
      <mesh castShadow position={[-2.4, 0.28, 0]} geometry={box(1.3, 0.56, 0.7)} material={mat("#d9b45e", 1)} />
      <mesh castShadow position={[-2.4, 0.84, 0]} geometry={box(1.3, 0.56, 0.7)} material={mat("#cfa954", 1)} />
      <mesh castShadow position={[-2.4, 0.28, 0.75]} geometry={box(1.3, 0.56, 0.7)} material={mat("#d2ac56", 1)} />
    </group>
  );
}

/* ============================================================ GALINHEIRO */
export function Coop({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[[0.9, 0.7], [-0.9, 0.7], [0.9, -0.7], [-0.9, -0.7]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.25, z]} geometry={box(0.12, 0.5, 0.12)} material={mat("#6d4c30")} />
      ))}
      <mesh castShadow position={[0, 1.2, 0]} geometry={box(2.2, 1.4, 1.8)} material={mat("#b4553a")} />
      <group position={[0, 1.9, 0]}>
        <Slab a={[1.3, 0]} b={[0, 0.9]} d={2.2} t={0.1} color="#4f453d" />
        <Slab a={[-1.3, 0]} b={[0, 0.9]} d={2.2} t={0.1} color="#4f453d" />
      </group>
      <mesh position={[0, 1.2, 0.92]} geometry={box(0.5, 0.6, 0.04)} material={mat("#2a1d16")} />
      <mesh position={[0.6, 1.5, 0.92]} geometry={box(0.4, 0.4, 0.04)} material={windowMat} />
      <mesh position={[0, 0.34, 1.35]} rotation={[0.4, 0, 0]} geometry={box(0.5, 0.04, 1.2)} material={mat("#8a6b4a")} />
      <mesh position={[1.3, 1.1, 0]} geometry={box(0.5, 0.5, 1.0)} material={mat("#a14a34")} />
    </group>
  );
}

/* ============================================================ BEBEDOURO */
export function Trough({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh castShadow position={[0, 0.3, 0]} geometry={box(1.8, 0.6, 0.6)} material={mat("#7b5a3a")} />
      <mesh position={[0, 0.58, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.6, 0.4]} />
        <meshStandardMaterial color="#3d7d9a" roughness={0.1} metalness={0.2} />
      </mesh>
    </group>
  );
}

/* ============================================================ CERCA */
export function Fence({ pts, closed = true, gap }: { pts: [number, number][]; closed?: boolean; gap?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const { posts, rails } = useMemo(() => {
    const posts: [number, number][] = [];
    const rails: { x: number; z: number; len: number; ang: number }[] = [];
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const k = Math.max(1, Math.round(len / 2.4));
      for (let j = 0; j < k; j++) posts.push([a[0] + (dx * j) / k, a[1] + (dz * j) / k]);
      if (!closed && i === n - 1) posts.push([b[0], b[1]]);
      if (gap !== undefined && i === gap) continue;
      rails.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, len, ang: -Math.atan2(dz, dx) });
    }
    return { posts, rails };
  }, [pts, closed, gap]);

  useLayoutEffect(() => {
    const d = new THREE.Object3D();
    posts.forEach(([x, z], i) => {
      d.position.set(x, 0.6, z);
      d.updateMatrix();
      ref.current.setMatrixAt(i, d.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [posts]);

  return (
    <group>
      <instancedMesh ref={ref} args={[box(0.16, 1.2, 0.16), mat("#8a6b4a", 1), posts.length]} castShadow frustumCulled={false} />
      {rails.map((r, i) => (
        <group key={i} position={[r.x, 0, r.z]} rotation={[0, r.ang, 0]}>
          <mesh castShadow position={[0, 1.0, 0]} geometry={box(r.len, 0.1, 0.06)} material={mat("#9a7a56", 1)} />
          <mesh castShadow position={[0, 0.62, 0]} geometry={box(r.len, 0.1, 0.06)} material={mat("#9a7a56", 1)} />
          <mesh position={[0, 0.26, 0]} geometry={box(r.len, 0.08, 0.05)} material={mat("#8f7050", 1)} />
        </group>
      ))}
    </group>
  );
}
