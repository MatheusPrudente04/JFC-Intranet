import * as THREE from "three";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { box, sph, cyl, cone, mat, clamp, lerpAngle, rand } from "./shared";
import { env } from "./shared";
import { Speaker } from "./Speech";

/* ============================================================
   ANIMAIS — andam de forma autônoma (máquina de estados simples),
   pastam, ciscam e reagem ao clima (ficam mais quietos na
   tempestade/noite). Nenhum deles é clicável.
   ============================================================ */
interface Anim {
  mv: number;
  ph: number;
  graze: number;
  t: number;
}

interface WanderOpts {
  area: [number, number, number, number]; // x0,x1,z0,z1
  speed: number;
  idle?: [number, number];
  inside?: (x: number, z: number) => boolean;
  hideAtNight?: boolean;
  y?: number;
  gait?: number;
}

function useWander(o: WanderOpts) {
  const g = useRef<THREE.Group>(null!);
  const a = useRef<Anim>({ mv: 0, ph: Math.random() * 6, graze: 0, t: 0 });
  const S = useRef({
    x: 0, z: 0, hd: Math.random() * 6.28, tx: 0, tz: 0,
    walking: false, until: 0, init: false, grazing: true, since: 0,
  });

  const pick = () => {
    const [x0, x1, z0, z1] = o.area;
    for (let i = 0; i < 14; i++) {
      const x = rand(x0, x1);
      const z = rand(z0, z1);
      if (!o.inside || o.inside(x, z)) return [x, z] as const;
    }
    return [(x0 + x1) / 2, (z0 + z1) / 2] as const;
  };

  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const t = st.clock.elapsedTime;
    const s = S.current;
    const idle = o.idle ?? [3, 9];
    if (!s.init) {
      s.init = true;
      const [x, z] = pick();
      s.x = x;
      s.z = z;
      s.until = t + rand(0, idle[1]);
    }
    const act = clamp(1 - env.storm * 0.7 - env.dark * 0.35 - env.wet * 0.15, 0.15, 1);
    if (!s.walking && t > s.until) {
      if (Math.random() < act) {
        const [x, z] = pick();
        s.tx = x;
        s.tz = z;
        s.walking = true;
        s.since = t;
      } else s.until = t + rand(3, 8);
    }
    if (s.walking) {
      const dx = s.tx - s.x;
      const dz = s.tz - s.z;
      const dist = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      const before = s.hd;
      s.hd = lerpAngle(s.hd, want, 1 - Math.exp(-dt * 3.5));
      const turn = Math.abs(((want - before + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const sp = o.speed * (turn < 0.7 ? 1 : 0.15) * (0.7 + 0.3 * act);
      s.x += Math.sin(s.hd) * sp * dt;
      s.z += Math.cos(s.hd) * sp * dt;
      if (dist < 0.4 || t - s.since > 30) {
        s.walking = false;
        s.until = t + rand(idle[0], idle[1]);
        s.grazing = Math.random() < 0.65;
      }
    }
    const A = a.current;
    A.mv += ((s.walking ? 1 : 0) - A.mv) * Math.min(1, dt * 5);
    A.ph += dt * o.speed * (o.gait ?? 4.2) * A.mv;
    A.graze += ((!s.walking && s.grazing ? 1 : 0) - A.graze) * Math.min(1, dt * 2.2);
    A.t = t;
    g.current.position.set(s.x, o.y ?? 0, s.z);
    g.current.rotation.y = s.hd;
    g.current.visible = !(o.hideAtNight && env.dark > 0.8);
  });
  return { g, a };
}

type LegRef = (el: THREE.Group | null) => void;

function Leg({ r, x, y, z, h, t, color, hoof }: { r: LegRef; x: number; y: number; z: number; h: number; t: number; color: string; hoof?: string }) {
  return (
    <group ref={r} position={[x, y, z]}>
      <mesh castShadow position={[0, -h / 2, 0]} geometry={box(t, h, t)} material={mat(color)} />
      {hoof && <mesh position={[0, -h + 0.035, 0]} geometry={box(t * 1.08, 0.07, t * 1.08)} material={mat(hoof)} />}
    </group>
  );
}

function gait(legs: (THREE.Group | null)[], ph: number, mv: number, amp: number) {
  const phases = [0, Math.PI, Math.PI, 0];
  for (let i = 0; i < legs.length; i++) {
    const l = legs[i];
    if (l) l.rotation.x = Math.sin(ph + phases[i]) * amp * mv;
  }
}

const eye = (x: number, y: number, z: number, r = 0.025) => (
  <mesh position={[x, y, z]} geometry={sph(r, 6, 5)} material={mat("#101010", 0.3)} />
);

/* ============================================================ VACA */
export function Cow({ area, brown = false, scale = 1 }: { area: WanderOpts["area"]; brown?: boolean; scale?: number }) {
  const { g, a } = useWander({ area, speed: 0.65, idle: [5, 14], gait: 4 });
  const legs = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null!);
  const tail = useRef<THREE.Group>(null!);
  const body = brown ? "#8a5636" : "#f2efe8";
  const patch = brown ? "#efe7d8" : "#1d1d1f";
  useFrame(() => {
    const A = a.current;
    gait(legs.current, A.ph, A.mv, 0.42);
    head.current.rotation.x = A.graze * 0.85 - 0.04 + Math.sin(A.ph * 0.5) * 0.05 * A.mv;
    tail.current.rotation.z = Math.sin(A.t * 2.1) * 0.22;
    tail.current.rotation.x = 0.1 + Math.sin(A.t * 1.3) * 0.05;
  });
  const lr = (i: number): LegRef => (el) => { legs.current[i] = el; };
  return (
    <group ref={g}>
      <group scale={scale}>
        <mesh castShadow position={[0, 1.0, 0]} geometry={box(0.78, 0.74, 1.5)} material={mat(body)} />
        <mesh position={[0.395, 1.05, 0.25]} geometry={box(0.02, 0.4, 0.45)} material={mat(patch)} />
        <mesh position={[-0.395, 1.15, -0.3]} geometry={box(0.02, 0.35, 0.42)} material={mat(patch)} />
        <mesh position={[0.1, 1.375, 0.0]} geometry={box(0.36, 0.02, 0.5)} material={mat(patch)} />
        <mesh position={[-0.2, 1.378, -0.45]} geometry={box(0.3, 0.02, 0.32)} material={mat(patch)} />
        <mesh position={[0, 0.7, -0.35]} geometry={box(0.3, 0.16, 0.3)} material={mat("#f0b4b0")} />
        <group ref={head} position={[0, 1.25, 0.76]}>
          <mesh castShadow position={[0, -0.02, 0.15]} geometry={box(0.38, 0.42, 0.4)} material={mat(body)} />
          <mesh castShadow position={[0, -0.2, 0.5]} geometry={box(0.34, 0.36, 0.42)} material={mat(body)} />
          <mesh position={[-0.1, -0.05, 0.52]} geometry={box(0.16, 0.14, 0.2)} material={mat(patch)} />
          <mesh position={[0, -0.3, 0.73]} geometry={box(0.3, 0.2, 0.12)} material={mat("#f0b4b0")} />
          <mesh position={[0.08, -0.26, 0.8]} geometry={sph(0.02, 5, 4)} material={mat("#4a2a2a")} />
          <mesh position={[-0.08, -0.26, 0.8]} geometry={sph(0.02, 5, 4)} material={mat("#4a2a2a")} />
          {eye(0.18, -0.1, 0.55)}
          {eye(-0.18, -0.1, 0.55)}
          <mesh position={[0.26, 0.02, 0.38]} rotation={[0, 0, 0.3]} geometry={box(0.18, 0.05, 0.11)} material={mat(body)} />
          <mesh position={[-0.26, 0.02, 0.38]} rotation={[0, 0, -0.3]} geometry={box(0.18, 0.05, 0.11)} material={mat(body)} />
          <mesh position={[0.13, 0.2, 0.36]} rotation={[0, 0, -0.5]} geometry={cone(0.025, 0.14, 5)} material={mat("#e9e0c8")} />
          <mesh position={[-0.13, 0.2, 0.36]} rotation={[0, 0, 0.5]} geometry={cone(0.025, 0.14, 5)} material={mat("#e9e0c8")} />
        </group>
        <group ref={tail} position={[0, 1.3, -0.76]}>
          <mesh position={[0, -0.34, -0.03]} geometry={box(0.05, 0.7, 0.05)} material={mat(body)} />
          <mesh position={[0, -0.72, -0.03]} geometry={box(0.09, 0.14, 0.09)} material={mat(patch)} />
        </group>
        <Leg r={lr(0)} x={0.28} y={0.64} z={0.55} h={0.64} t={0.17} color={body} hoof="#2b2420" />
        <Leg r={lr(1)} x={-0.28} y={0.64} z={0.55} h={0.64} t={0.17} color={body} hoof="#2b2420" />
        <Leg r={lr(2)} x={0.28} y={0.64} z={-0.55} h={0.64} t={0.17} color={body} hoof="#2b2420" />
        <Leg r={lr(3)} x={-0.28} y={0.64} z={-0.55} h={0.64} t={0.17} color={body} hoof="#2b2420" />
      </group>
      <Speaker kind="cow" y={2.3 * scale} />
    </group>
  );
}

/* ============================================================ OVELHA */
export function Sheep({ area, scale = 1 }: { area: WanderOpts["area"]; scale?: number }) {
  const { g, a } = useWander({ area, speed: 0.6, idle: [4, 11], gait: 5.5 });
  const legs = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null!);
  const wool = "#efeadc";
  useFrame(() => {
    const A = a.current;
    gait(legs.current, A.ph, A.mv, 0.5);
    head.current.rotation.x = A.graze * 0.95 + Math.sin(A.t * 0.8) * 0.03;
  });
  const lr = (i: number): LegRef => (el) => { legs.current[i] = el; };
  return (
    <group ref={g}>
      <group scale={scale}>
        <mesh castShadow position={[0, 0.7, 0]} scale={[0.62, 0.5, 0.88]} geometry={new THREE.IcosahedronGeometry(0.5, 1)} material={mat(wool, 1)} />
        <mesh position={[0.28, 0.78, 0.2]} geometry={sph(0.26, 7, 5)} material={mat(wool, 1)} />
        <mesh position={[-0.28, 0.78, 0.15]} geometry={sph(0.26, 7, 5)} material={mat(wool, 1)} />
        <mesh position={[0, 0.98, -0.05]} geometry={sph(0.28, 7, 5)} material={mat(wool, 1)} />
        <mesh position={[0, 0.78, -0.5]} geometry={sph(0.26, 7, 5)} material={mat(wool, 1)} />
        <mesh position={[0.2, 0.7, -0.4]} geometry={sph(0.2, 6, 5)} material={mat(wool, 1)} />
        <group ref={head} position={[0, 0.82, 0.48]}>
          <mesh position={[0, 0.0, 0.0]} geometry={sph(0.22, 7, 5)} material={mat(wool, 1)} />
          <mesh castShadow position={[0, -0.1, 0.2]} geometry={box(0.2, 0.26, 0.3)} material={mat("#3d3633")} />
          <mesh position={[0.14, -0.02, 0.12]} rotation={[0, 0, 0.5]} geometry={box(0.17, 0.05, 0.09)} material={mat("#3d3633")} />
          <mesh position={[-0.14, -0.02, 0.12]} rotation={[0, 0, -0.5]} geometry={box(0.17, 0.05, 0.09)} material={mat("#3d3633")} />
          {eye(0.08, -0.04, 0.3, 0.02)}
          {eye(-0.08, -0.04, 0.3, 0.02)}
        </group>
        <Leg r={lr(0)} x={0.2} y={0.42} z={0.3} h={0.42} t={0.075} color="#3d3633" />
        <Leg r={lr(1)} x={-0.2} y={0.42} z={0.3} h={0.42} t={0.075} color="#3d3633" />
        <Leg r={lr(2)} x={0.2} y={0.42} z={-0.3} h={0.42} t={0.075} color="#3d3633" />
        <Leg r={lr(3)} x={-0.2} y={0.42} z={-0.3} h={0.42} t={0.075} color="#3d3633" />
      </group>
      <Speaker kind="sheep" y={1.45 * scale} />
    </group>
  );
}

/* ============================================================ PORCO */
export function Pig({ area, scale = 1 }: { area: WanderOpts["area"]; scale?: number }) {
  const { g, a } = useWander({ area, speed: 0.55, idle: [5, 13], gait: 6 });
  const legs = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null!);
  const c = "#eaa9a0";
  useFrame(() => {
    const A = a.current;
    gait(legs.current, A.ph, A.mv, 0.5);
    head.current.rotation.x = A.graze * 0.6 + Math.sin(A.t * 6) * 0.05 * A.graze;
  });
  const lr = (i: number): LegRef => (el) => { legs.current[i] = el; };
  return (
    <group ref={g}>
      <group scale={scale}>
        <mesh castShadow position={[0, 0.58, 0]} scale={[0.42, 0.4, 0.68]} geometry={sph(1, 12, 9)} material={mat(c, 0.7)} />
        <group ref={head} position={[0, 0.64, 0.6]}>
          <mesh castShadow geometry={sph(0.27, 10, 8)} scale={[1, 0.95, 1.05]} material={mat(c, 0.7)} />
          <mesh position={[0, -0.06, 0.28]} rotation={[Math.PI / 2, 0, 0]} geometry={cyl(0.12, 0.13, 0.12, 10)} material={mat("#f3b9b1", 0.6)} />
          <mesh position={[0.045, -0.06, 0.35]} geometry={sph(0.018, 5, 4)} material={mat("#6a3a3a")} />
          <mesh position={[-0.045, -0.06, 0.35]} geometry={sph(0.018, 5, 4)} material={mat("#6a3a3a")} />
          <mesh position={[0.16, 0.2, -0.02]} rotation={[0.5, 0, -0.5]} geometry={cone(0.1, 0.17, 3)} material={mat("#e39b92")} />
          <mesh position={[-0.16, 0.2, -0.02]} rotation={[0.5, 0, 0.5]} geometry={cone(0.1, 0.17, 3)} material={mat("#e39b92")} />
          {eye(0.12, 0.07, 0.2, 0.022)}
          {eye(-0.12, 0.07, 0.2, 0.022)}
        </group>
        <mesh position={[0, 0.7, -0.68]} geometry={sph(0.045, 5, 4)} material={mat("#e39b92")} />
        <mesh position={[0.03, 0.74, -0.72]} geometry={sph(0.035, 5, 4)} material={mat("#e39b92")} />
        <Leg r={lr(0)} x={0.2} y={0.3} z={0.4} h={0.3} t={0.12} color="#e39b92" hoof="#4a3a36" />
        <Leg r={lr(1)} x={-0.2} y={0.3} z={0.4} h={0.3} t={0.12} color="#e39b92" hoof="#4a3a36" />
        <Leg r={lr(2)} x={0.2} y={0.3} z={-0.4} h={0.3} t={0.12} color="#e39b92" hoof="#4a3a36" />
        <Leg r={lr(3)} x={-0.2} y={0.3} z={-0.4} h={0.3} t={0.12} color="#e39b92" hoof="#4a3a36" />
      </group>
      <Speaker kind="pig" y={1.3 * scale} />
    </group>
  );
}

/* ============================================================ CAVALO */
export function Horse({ area }: { area: WanderOpts["area"] }) {
  const { g, a } = useWander({ area, speed: 1.0, idle: [6, 16], gait: 3.2 });
  const legs = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null!);
  const tail = useRef<THREE.Group>(null!);
  const c = "#7b4a28";
  const dark = "#2a1a12";
  useFrame(() => {
    const A = a.current;
    gait(legs.current, A.ph, A.mv, 0.5);
    head.current.rotation.x = A.graze * 0.95 + Math.sin(A.ph * 0.5) * 0.05 * A.mv - 0.05;
    tail.current.rotation.z = Math.sin(A.t * 1.7) * 0.18;
    tail.current.rotation.x = 0.15 + A.mv * 0.2;
  });
  const lr = (i: number): LegRef => (el) => { legs.current[i] = el; };
  return (
    <group ref={g}>
      <mesh castShadow position={[0, 1.38, 0]} geometry={box(0.56, 0.62, 1.4)} material={mat(c)} />
      <mesh position={[0, 1.04, 0]} geometry={box(0.5, 0.1, 1.2)} material={mat("#6a3e20")} />
      <group ref={head} position={[0, 1.55, 0.62]}>
        <mesh castShadow position={[0, 0.3, 0.12]} rotation={[0.5, 0, 0]} geometry={box(0.24, 0.7, 0.3)} material={mat(c)} />
        <mesh castShadow position={[0, 0.66, 0.4]} rotation={[0.95, 0, 0]} geometry={box(0.2, 0.2, 0.52)} material={mat(c)} />
        <mesh position={[0, 0.61, 0.58]} rotation={[0.95, 0, 0]} geometry={box(0.06, 0.12, 0.3)} material={mat("#f1ece0")} />
        <mesh position={[0, 0.52, 0.68]} rotation={[0.95, 0, 0]} geometry={box(0.17, 0.12, 0.14)} material={mat("#3a2418")} />
        <mesh position={[0.1, 0.8, 0.26]} rotation={[0.2, 0, 0.2]} geometry={cone(0.045, 0.14, 4)} material={mat(c)} />
        <mesh position={[-0.1, 0.8, 0.26]} rotation={[0.2, 0, -0.2]} geometry={cone(0.045, 0.14, 4)} material={mat(c)} />
        <mesh position={[0, 0.34, -0.08]} rotation={[0.5, 0, 0]} geometry={box(0.07, 0.62, 0.1)} material={mat(dark)} />
        {eye(0.11, 0.7, 0.34, 0.025)}
        {eye(-0.11, 0.7, 0.34, 0.025)}
      </group>
      <group ref={tail} position={[0, 1.6, -0.7]}>
        <mesh position={[0, -0.35, -0.05]} geometry={box(0.1, 0.75, 0.1)} material={mat(dark)} />
      </group>
      <Leg r={lr(0)} x={0.2} y={1.06} z={0.55} h={1.04} t={0.12} color={c} hoof="#201612" />
      <Leg r={lr(1)} x={-0.2} y={1.06} z={0.55} h={1.04} t={0.12} color={c} hoof="#201612" />
      <Leg r={lr(2)} x={0.2} y={1.06} z={-0.55} h={1.04} t={0.12} color={c} hoof="#201612" />
      <Leg r={lr(3)} x={-0.2} y={1.06} z={-0.55} h={1.04} t={0.12} color={c} hoof="#201612" />
      <Speaker kind="horse" y={2.6} />
    </group>
  );
}

/* ============================================================ GALINHA / GALO */
export function Chicken({
  area, color = "#f4f1ea", rooster = false,
}: { area: WanderOpts["area"]; color?: string; rooster?: boolean }) {
  const { g, a } = useWander({ area, speed: 0.5, idle: [2, 7], gait: 9, hideAtNight: true });
  const legs = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null!);
  const bodyG = useRef<THREE.Group>(null!);
  const s = rooster ? 1.2 : 0.9;
  useFrame(() => {
    const A = a.current;
    const sw = Math.sin(A.ph);
    if (legs.current[0]) legs.current[0].rotation.x = sw * 0.7 * A.mv;
    if (legs.current[1]) legs.current[1].rotation.x = -sw * 0.7 * A.mv;
    const peck = A.graze > 0.3 ? Math.max(0, Math.sin(A.t * 7 + A.ph)) : 0;
    head.current.rotation.x = A.graze * (0.2 + peck * 1.0);
    head.current.position.z = 0.17 + Math.sin(A.ph * 2) * 0.03 * A.mv;
    bodyG.current.rotation.x = A.graze * 0.25 * (0.4 + peck * 0.6);
    bodyG.current.position.y = Math.abs(Math.sin(A.ph)) * 0.015 * A.mv;
  });
  const tailC = rooster ? "#1f4d3a" : color;
  return (
    <group ref={g}>
      <group scale={s}>
        <group ref={bodyG}>
          <mesh castShadow position={[0, 0.36, 0]} scale={[0.9, 1, 1.3]} geometry={sph(0.17, 8, 6)} material={mat(color)} />
          <mesh position={[0.15, 0.37, -0.02]} scale={[0.3, 0.75, 1.1]} geometry={sph(0.12, 6, 5)} material={mat(color, 0.9)} />
          <mesh position={[-0.15, 0.37, -0.02]} scale={[0.3, 0.75, 1.1]} geometry={sph(0.12, 6, 5)} material={mat(color, 0.9)} />
          <mesh position={[0, 0.5, -0.24]} rotation={[-0.7, 0, 0]} geometry={box(0.04, rooster ? 0.34 : 0.2, 0.12)} material={mat(tailC)} />
          <mesh position={[0.05, 0.5, -0.23]} rotation={[-0.55, 0, 0.25]} geometry={box(0.04, rooster ? 0.3 : 0.18, 0.1)} material={mat(tailC)} />
          <mesh position={[-0.05, 0.5, -0.23]} rotation={[-0.55, 0, -0.25]} geometry={box(0.04, rooster ? 0.3 : 0.18, 0.1)} material={mat(tailC)} />
          <group ref={head} position={[0, 0.54, 0.17]}>
            <mesh castShadow geometry={sph(0.075, 7, 6)} material={mat(color)} />
            <mesh position={[0, 0.085, 0]} geometry={box(0.025, rooster ? 0.09 : 0.06, 0.09)} material={mat("#d3262a")} />
            <mesh position={[0, -0.01, 0.09]} rotation={[Math.PI / 2, 0, 0]} geometry={cone(0.025, 0.08, 4)} material={mat("#f0a020")} />
            <mesh position={[0, -0.07, 0.06]} geometry={sph(0.02, 5, 4)} material={mat("#d3262a")} />
            {eye(0.05, 0.02, 0.05, 0.012)}
            {eye(-0.05, 0.02, 0.05, 0.012)}
          </group>
        </group>
        <group ref={(el) => { legs.current[0] = el; }} position={[0.05, 0.22, 0.02]}>
          <mesh position={[0, -0.1, 0]} geometry={cyl(0.012, 0.012, 0.22, 4)} material={mat("#e5a020")} />
          <mesh position={[0, -0.21, 0.03]} geometry={box(0.05, 0.015, 0.09)} material={mat("#e5a020")} />
        </group>
        <group ref={(el) => { legs.current[1] = el; }} position={[-0.05, 0.22, 0.02]}>
          <mesh position={[0, -0.1, 0]} geometry={cyl(0.012, 0.012, 0.22, 4)} material={mat("#e5a020")} />
          <mesh position={[0, -0.21, 0.03]} geometry={box(0.05, 0.015, 0.09)} material={mat("#e5a020")} />
        </group>
      </group>
      <Speaker kind={rooster ? "rooster" : "chicken"} y={0.95 * s} quietAtNight />
    </group>
  );
}

/* ============================================================ PATO */
export function Duck({ pond }: { pond: [number, number, number, number] }) {
  const [cx, cz, rx, rz] = pond;
  const { g, a } = useWander({
    area: [cx - rx * 0.8, cx + rx * 0.8, cz - rz * 0.8, cz + rz * 0.8],
    inside: (x, z) => ((x - cx) / (rx * 0.82)) ** 2 + ((z - cz) / (rz * 0.82)) ** 2 < 1,
    speed: 0.32,
    idle: [3, 9],
    gait: 3,
    y: 0.05,
  });
  const head = useRef<THREE.Group>(null!);
  const bob = useRef<THREE.Group>(null!);
  const ring = useRef<THREE.Mesh>(null!);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame(() => {
    const A = a.current;
    bob.current.position.y = Math.sin(A.t * 1.6 + A.ph * 0.2) * 0.012;
    bob.current.rotation.z = Math.sin(A.t * 1.3) * 0.04;
    head.current.rotation.x = A.graze * Math.max(0, Math.sin(A.t * 1.4)) * 0.9;
    const f = (A.t * 0.45) % 1;
    ring.current.scale.setScalar(0.6 + f * 1.7);
    ringMat.current.opacity = 0.35 * (1 - f);
  });
  return (
    <group ref={g}>
      <group ref={bob}>
        <mesh castShadow position={[0, 0.1, 0]} scale={[0.8, 0.6, 1.4]} geometry={sph(0.16, 8, 6)} material={mat("#a38967")} />
        <mesh position={[0, 0.14, -0.2]} rotation={[-0.6, 0, 0]} geometry={cone(0.05, 0.12, 4)} material={mat("#2c2824")} />
        <group ref={head} position={[0, 0.2, 0.17]}>
          <mesh position={[0, 0.07, 0.02]} geometry={cyl(0.035, 0.05, 0.14, 6)} material={mat("#1f5d3a")} />
          <mesh position={[0, 0.16, 0.04]} geometry={sph(0.065, 7, 6)} material={mat("#1f5d3a")} />
          <mesh position={[0, 0.15, 0.11]} geometry={box(0.07, 0.025, 0.09)} material={mat("#e8b422")} />
          {eye(0.04, 0.18, 0.08, 0.012)}
          {eye(-0.04, 0.18, 0.08, 0.012)}
        </group>
      </group>
      <mesh ref={ring} position={[0, 0.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.25, 0.28, 20]} />
        <meshBasicMaterial ref={ringMat} color="#e9f6ff" transparent opacity={0.3} depthWrite={false} fog={false} />
      </mesh>
      <Speaker kind="duck" y={0.7} />
    </group>
  );
}
