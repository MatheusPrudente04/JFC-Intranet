import * as THREE from "three";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { box, sph, cyl, cone, mat, metal, glass, env, clamp, lerpAngle, merge, paint, place } from "./shared";
import { Speaker } from "./Speech";

/* ============================================================
   PESSOAS, TRATOR E ESPANTALHO — nada é clicável; a "interação"
   é só uma fala rara de vez em quando.
   ============================================================ */

/* ---------------- fazendeiro ---------------- */
interface WalkOpts {
  x0: number;
  x1: number;
  z: number;
  speed: number;
  offset: number;
  shirt: string;
  pants: string;
  hat: string;
  skin: string;
  umbrella?: string;
}

/** posição do fazendeiro da estrada — o cachorro segue esse alvo */
export const roadWalker = { x: -20, z: 21, dir: 1, moving: 1 };

export function Farmer({ o, leader = false }: { o: WalkOpts; leader?: boolean }) {
  const g = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const armL = useRef<THREE.Group>(null!);
  const armR = useRef<THREE.Group>(null!);
  const umb = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const st = useRef({ s: o.offset, hd: Math.PI / 2 });
  const L = Math.abs(o.x1 - o.x0);
  const sgn = Math.sign(o.x1 - o.x0) || 1;

  useFrame((_s, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const S = st.current;
    const hurry = 1 + env.wet * 0.35 + env.storm * 0.25;
    const stop = env.dark > 0.8 ? 0 : 1;
    S.s += dt * o.speed * hurry * stop;
    const m = ((S.s % (2 * L)) + 2 * L) % (2 * L);
    const fwd = m < L;
    const x = o.x0 + sgn * (fwd ? m : 2 * L - m);
    const dir = (fwd ? 1 : -1) * sgn;
    const want = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    S.hd = lerpAngle(S.hd, want, 1 - Math.exp(-dt * 6));
    const ph = S.s * 3.6;
    const w = Math.sin(ph);
    g.current.position.set(x, 0, o.z);
    g.current.rotation.y = S.hd;
    g.current.visible = env.dark < 0.8;
    body.current.position.y = Math.abs(w) * 0.04;
    legL.current.rotation.x = w * 0.6;
    legR.current.rotation.x = -w * 0.6;
    const umbOn = env.wet > 0.25 || env.snow > 0.3;
    if (umb.current) umb.current.visible = umbOn;
    armL.current.rotation.x = -w * 0.5;
    armR.current.rotation.x = o.umbrella && umbOn ? -1.0 : w * 0.5;
    if (leader) {
      roadWalker.x = x;
      roadWalker.z = o.z;
      roadWalker.dir = dir;
      roadWalker.moving = stop;
    }
  });

  return (
    <group ref={g}>
      <group ref={body}>
        <group ref={legL} position={[0.1, 0.9, 0]}>
          <mesh castShadow position={[0, -0.42, 0]} geometry={box(0.17, 0.84, 0.18)} material={mat(o.pants)} />
          <mesh position={[0, -0.86, 0.04]} geometry={box(0.19, 0.14, 0.28)} material={mat("#2b2119")} />
        </group>
        <group ref={legR} position={[-0.1, 0.9, 0]}>
          <mesh castShadow position={[0, -0.42, 0]} geometry={box(0.17, 0.84, 0.18)} material={mat(o.pants)} />
          <mesh position={[0, -0.86, 0.04]} geometry={box(0.19, 0.14, 0.28)} material={mat("#2b2119")} />
        </group>
        <mesh castShadow position={[0, 1.22, 0]} geometry={box(0.5, 0.62, 0.28)} material={mat(o.shirt)} />
        <mesh position={[0, 0.94, 0]} geometry={box(0.51, 0.06, 0.29)} material={mat("#3a2a1c")} />
        <group ref={armL} position={[0.31, 1.46, 0]}>
          <mesh castShadow position={[0, -0.28, 0]} geometry={box(0.12, 0.58, 0.13)} material={mat(o.shirt)} />
          <mesh position={[0, -0.62, 0]} geometry={sph(0.06, 6, 5)} material={mat(o.skin)} />
        </group>
        <group ref={armR} position={[-0.31, 1.46, 0]}>
          <mesh castShadow position={[0, -0.28, 0]} geometry={box(0.12, 0.58, 0.13)} material={mat(o.shirt)} />
          <mesh position={[0, -0.62, 0]} geometry={sph(0.06, 6, 5)} material={mat(o.skin)} />
        </group>
        <mesh position={[0, 1.6, 0]} geometry={cyl(0.06, 0.07, 0.1, 6)} material={mat(o.skin)} />
        <mesh castShadow position={[0, 1.74, 0]} geometry={sph(0.15, 9, 8)} material={mat(o.skin)} />
        <mesh position={[0.055, 1.75, 0.13]} geometry={sph(0.016, 5, 4)} material={mat("#1a1a1a", 0.3)} />
        <mesh position={[-0.055, 1.75, 0.13]} geometry={sph(0.016, 5, 4)} material={mat("#1a1a1a", 0.3)} />
        <mesh position={[0, 1.71, 0.15]} geometry={sph(0.025, 5, 4)} material={mat(o.skin)} />
        <mesh position={[0, 1.86, 0]} geometry={cyl(0.34, 0.34, 0.025, 16)} material={mat(o.hat, 1)} />
        <mesh position={[0, 1.93, 0]} geometry={cyl(0.15, 0.18, 0.14, 12)} material={mat(o.hat, 1)} />
        <mesh position={[0, 1.89, 0]} geometry={cyl(0.185, 0.185, 0.04, 12)} material={mat("#6a3a22")} />
        {o.umbrella && (
          <group ref={umb} position={[-0.32, 1.1, 0.2]} visible={false}>
            <mesh position={[0, 0.55, 0]} geometry={cyl(0.012, 0.012, 1.3, 5)} material={mat("#2a2a2a")} />
            <mesh position={[0, 1.22, 0]} geometry={cone(0.62, 0.3, 12)} material={mat(o.umbrella, 0.7)} />
          </group>
        )}
      </group>
      <Speaker kind="farmer" y={2.35} quietAtNight />
    </group>
  );
}

/* ---------------- cachorro (segue o fazendeiro da estrada) ---------------- */
export function Dog() {
  const g = useRef<THREE.Group>(null!);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null!);
  const tail = useRef<THREE.Group>(null!);
  const S = useRef({ x: -22, z: 22.2, hd: 1.5, mv: 0, ph: 0 });
  const black = "#26262a";
  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const t = st.clock.elapsedTime;
    const s = S.current;
    const tx = roadWalker.x - roadWalker.dir * 1.5 + Math.sin(t * 0.35) * 0.6;
    const tz = roadWalker.z + 1.1 + Math.cos(t * 0.45) * 0.5;
    const dx = tx - s.x;
    const dz = tz - s.z;
    const d = Math.hypot(dx, dz);
    const sp = Math.min(d * 1.8, 3.0) * roadWalker.moving;
    if (sp > 0.25) s.hd = lerpAngle(s.hd, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7));
    else s.hd = lerpAngle(s.hd, roadWalker.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 1 - Math.exp(-dt * 2));
    s.x += (dx / (d || 1)) * sp * dt;
    s.z += (dz / (d || 1)) * sp * dt;
    s.mv += (clamp(sp / 1.2) - s.mv) * Math.min(1, dt * 6);
    s.ph += dt * (3 + sp * 4.5) * (s.mv > 0.05 ? 1 : 0);
    g.current.position.set(s.x, 0, s.z);
    g.current.rotation.y = s.hd;
    g.current.visible = env.dark < 0.8;
    const ph = [0, Math.PI, Math.PI, 0];
    legs.current.forEach((l, i) => l && (l.rotation.x = Math.sin(s.ph + ph[i]) * 0.7 * s.mv));
    tail.current.rotation.y = Math.sin(t * (6 + s.mv * 8)) * 0.55;
    head.current.rotation.x = Math.sin(t * 2) * 0.05 + (1 - s.mv) * 0.05;
  });
  const lr = (i: number) => (el: THREE.Group | null) => { legs.current[i] = el; };
  const Lg = ({ i, x, z }: { i: number; x: number; z: number }) => (
    <group ref={lr(i)} position={[x, 0.34, z]}>
      <mesh position={[0, -0.17, 0]} geometry={box(0.075, 0.34, 0.075)} material={mat(black)} />
      <mesh position={[0, -0.32, 0.01]} geometry={box(0.082, 0.07, 0.1)} material={mat("#f3f3f1")} />
    </group>
  );
  return (
    <group ref={g}>
      <mesh castShadow position={[0, 0.5, 0]} geometry={box(0.24, 0.26, 0.62)} material={mat(black)} />
      <mesh position={[0, 0.46, 0.2]} geometry={box(0.25, 0.2, 0.22)} material={mat("#f3f3f1")} />
      <group ref={head} position={[0, 0.66, 0.32]}>
        <mesh castShadow position={[0, 0.02, 0.06]} geometry={box(0.19, 0.19, 0.2)} material={mat(black)} />
        <mesh position={[0, -0.03, 0.2]} geometry={box(0.1, 0.09, 0.14)} material={mat("#f3f3f1")} />
        <mesh position={[0, -0.01, 0.28]} geometry={sph(0.02, 5, 4)} material={mat("#111", 0.3)} />
        <mesh position={[0.1, 0.1, 0.04]} rotation={[0, 0, -0.5]} geometry={box(0.07, 0.12, 0.05)} material={mat(black)} />
        <mesh position={[-0.1, 0.1, 0.04]} rotation={[0, 0, 0.5]} geometry={box(0.07, 0.12, 0.05)} material={mat(black)} />
        <mesh position={[0.05, 0.05, 0.15]} geometry={sph(0.015, 5, 4)} material={mat("#000", 0.3)} />
        <mesh position={[-0.05, 0.05, 0.15]} geometry={sph(0.015, 5, 4)} material={mat("#000", 0.3)} />
      </group>
      <group ref={tail} position={[0, 0.58, -0.3]} rotation={[-0.6, 0, 0]}>
        <mesh position={[0, 0, -0.14]} geometry={box(0.06, 0.06, 0.3)} material={mat(black)} />
        <mesh position={[0, 0, -0.3]} geometry={box(0.07, 0.07, 0.1)} material={mat("#f3f3f1")} />
      </group>
      <Lg i={0} x={0.09} z={0.22} />
      <Lg i={1} x={-0.09} z={0.22} />
      <Lg i={2} x={0.09} z={-0.22} />
      <Lg i={3} x={-0.09} z={-0.22} />
      <Speaker kind="dog" y={1.2} quietAtNight />
    </group>
  );
}

/* ---------------- trator ---------------- */
const LANE0 = 13.3;
const LANE1 = 16.7;
const XL = -29;
const XR = 29;
const ZC = (LANE0 + LANE1) / 2;
const RR = (LANE1 - LANE0) / 2;
const LEN = XR - XL;
const ARC = Math.PI * RR;
const TOTAL = 2 * LEN + 2 * ARC;

function pathAt(s: number) {
  s = ((s % TOTAL) + TOTAL) % TOTAL;
  if (s < LEN) return { x: XL + s, z: LANE0, dx: 1, dz: 0 };
  s -= LEN;
  if (s < ARC) {
    const a = s / RR;
    return { x: XR + RR * Math.sin(a), z: ZC - RR * Math.cos(a), dx: Math.cos(a), dz: Math.sin(a) };
  }
  s -= ARC;
  if (s < LEN) return { x: XR - s, z: LANE1, dx: -1, dz: 0 };
  s -= LEN;
  const a = s / RR;
  return { x: XL - RR * Math.sin(a), z: ZC + RR * Math.cos(a), dx: -Math.cos(a), dz: -Math.sin(a) };
}

const lampMat = new THREE.MeshStandardMaterial({ color: "#fff1c0", emissive: new THREE.Color("#ffe6a0"), emissiveIntensity: 0.1 });
const coneMat = new THREE.MeshBasicMaterial({
  color: "#ffe9a8", transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false,
});
const coneGeo = new THREE.ConeGeometry(1.0, 5, 12, 1, true);
const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

function makeWheel(R: number, W: number, lugs: number, hubC: string) {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(paint(place(new THREE.CylinderGeometry(R, R, W, 18), [0, 0, 0], [0, 0, Math.PI / 2]), "#1b1d20"));
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    parts.push(
      paint(
        place(new THREE.BoxGeometry(W * 1.02, R * 0.12, R * 0.22), [0, Math.cos(a) * R, Math.sin(a) * R], [a, 0, 0]),
        "#141618"
      )
    );
  }
  parts.push(paint(place(new THREE.CylinderGeometry(R * 0.5, R * 0.5, W * 1.04, 12), [0, 0, 0], [0, 0, Math.PI / 2]), hubC));
  parts.push(paint(place(new THREE.CylinderGeometry(R * 0.14, R * 0.14, W * 1.12, 8), [0, 0, 0], [0, 0, Math.PI / 2]), "#6b6f73"));
  return merge(parts);
}

export function Tractor() {
  const g = useRef<THREE.Group>(null!);
  const wRear = useRef<(THREE.Mesh | null)[]>([]);
  const wFront = useRef<(THREE.Mesh | null)[]>([]);
  const dust = useRef<THREE.Group>(null!);
  const st = useRef({ s: 8, v: 0, spin: 0 });
  const rearG = useMemo(() => makeWheel(0.62, 0.36, 12, "#e0b020"), []);
  const frontG = useMemo(() => makeWheel(0.36, 0.2, 8, "#e0b020"), []);
  const SC = 1.15;
  const red = "#b8312a";

  useFrame((s, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const S = st.current;
    const target = env.storm > 0.5 ? 0 : 2.0 * (1 - env.wet * 0.2);
    S.v += (target - S.v) * Math.min(1, dt * 1.2);
    S.s += S.v * dt;
    const p = pathAt(S.s);
    g.current.position.set(p.x, 0, p.z);
    g.current.rotation.y = Math.atan2(p.dx, p.dz);
    g.current.position.y = Math.sin(s.clock.elapsedTime * 11) * 0.008 * clamp(S.v);
    S.spin += (S.v * dt) / (0.62 * SC);
    wRear.current.forEach((w) => w && (w.rotation.x = S.spin));
    wFront.current.forEach((w) => w && (w.rotation.x = S.spin * 1.7));
    const lamp = clamp(env.dark * 1.2 + env.wet * 0.6 + env.fog * 0.8 + env.storm * 0.6);
    lampMat.emissiveIntensity = 0.12 + lamp * 3.2;
    coneMat.opacity = lamp * 0.13;
    dust.current.visible = env.wet < 0.3 && env.snow < 0.3 && S.v > 0.6;
  });

  return (
    <group ref={g}>
      <group scale={SC}>
        {/* motor + capô */}
        <mesh castShadow position={[0, 0.62, 0.35]} geometry={box(0.62, 0.36, 1.7)} material={mat("#2b3036")} />
        <mesh castShadow position={[0, 0.98, 0.78]} geometry={box(0.68, 0.5, 1.12)} material={mat(red, 0.55)} />
        <mesh position={[0, 1.25, 0.78]} geometry={box(0.5, 0.04, 1.0)} material={mat("#8f2520")} />
        <mesh position={[0, 0.94, 1.35]} geometry={box(0.6, 0.42, 0.05)} material={mat("#1d2024")} />
        {[0.82, 0.92, 1.02].map((y) => (
          <mesh key={y} position={[0, y, 1.38]} geometry={box(0.5, 0.03, 0.02)} material={metal("#a5aaae")} />
        ))}
        <mesh position={[0, 0.34, 0.95]} geometry={box(1.0, 0.1, 0.12)} material={mat("#2b3036")} />
        <mesh position={[0.2, 1.62, 0.95]} geometry={cyl(0.04, 0.045, 0.75, 8)} material={metal("#2a2a2a")} />
        <mesh position={[0.2, 2.0, 0.95]} geometry={cyl(0.06, 0.04, 0.05, 8)} material={metal("#2a2a2a")} />
        {[0.27, -0.27].map((x) => (
          <mesh key={x} position={[x, 1.02, 1.37]} geometry={sph(0.075, 8, 6)} material={lampMat} />
        ))}
        {[0.27, -0.27].map((x) => (
          <mesh key={"c" + x} position={[x, 1.02, 3.9]} rotation={[-Math.PI / 2, 0, 0]} geometry={coneGeo} material={coneMat} />
        ))}
        {/* cabine */}
        <mesh position={[0, 1.0, -0.45]} geometry={box(0.98, 0.08, 1.2)} material={mat("#2b3036")} />
        {[[0.46, 0.1], [-0.46, 0.1], [0.46, -1.0], [-0.46, -1.0]].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 1.55, z]} geometry={box(0.06, 1.1, 0.06)} material={mat("#2f3a35")} />
        ))}
        <mesh castShadow position={[0, 2.12, -0.45]} geometry={box(1.1, 0.07, 1.32)} material={mat("#2f3a35")} />
        <mesh position={[0, 1.55, 0.1]} geometry={box(0.86, 1.0, 0.02)} material={glass} />
        <mesh position={[0.47, 1.55, -0.45]} geometry={box(0.02, 1.0, 1.02)} material={glass} />
        <mesh position={[-0.47, 1.55, -0.45]} geometry={box(0.02, 1.0, 1.02)} material={glass} />
        <mesh position={[0, 1.55, -1.0]} geometry={box(0.86, 1.0, 0.02)} material={glass} />
        <mesh position={[0, 1.2, -0.62]} geometry={box(0.42, 0.14, 0.42)} material={mat("#1f1f22")} />
        <mesh position={[0, 1.5, -0.8]} geometry={box(0.42, 0.48, 0.08)} material={mat("#1f1f22")} />
        <mesh position={[0, 1.55, -0.02]} rotation={[0.9, 0, 0]} geometry={cyl(0.15, 0.15, 0.025, 12)} material={mat("#111")} />
        {/* motorista */}
        <mesh position={[0, 1.55, -0.62]} geometry={box(0.34, 0.45, 0.2)} material={mat("#3f6ea0")} />
        <mesh position={[0, 1.9, -0.62]} geometry={sph(0.11, 8, 6)} material={mat("#e0b08a")} />
        <mesh position={[0, 1.99, -0.62]} geometry={cyl(0.2, 0.2, 0.02, 12)} material={mat("#d8bd72", 1)} />
        <mesh position={[0, 2.03, -0.62]} geometry={cyl(0.1, 0.12, 0.08, 10)} material={mat("#d8bd72", 1)} />
        {/* paralamas */}
        {[0.78, -0.78].map((x) => (
          <mesh key={x} castShadow position={[x, 1.32, -0.55]} geometry={box(0.42, 0.06, 1.15)} material={mat("#8f2520")} />
        ))}
        {/* rodas */}
        {[0.8, -0.8].map((x, i) => (
          <mesh key={x} ref={(el) => { wRear.current[i] = el; }} castShadow position={[x, 0.62, -0.55]} geometry={rearG} material={wheelMat} />
        ))}
        {[0.56, -0.56].map((x, i) => (
          <mesh key={x} ref={(el) => { wFront.current[i] = el; }} castShadow position={[x, 0.36, 0.95]} geometry={frontG} material={wheelMat} />
        ))}
        {/* cultivador atrás */}
        <group position={[0, 0, -1.9]}>
          <mesh position={[0, 0.6, 0.2]} geometry={box(1.7, 0.08, 0.1)} material={metal("#555b60")} />
          <mesh position={[0.32, 0.58, 0.9]} geometry={box(0.05, 0.05, 1.5)} material={metal("#555b60")} />
          <mesh position={[-0.32, 0.58, 0.9]} geometry={box(0.05, 0.05, 1.5)} material={metal("#555b60")} />
          {[-0.75, -0.375, 0, 0.375, 0.75].map((x) => (
            <mesh key={x} position={[x, 0.36, 0.2]} rotation={[0.35, 0, 0]} geometry={box(0.035, 0.52, 0.07)} material={metal("#3e4449")} />
          ))}
        </group>
        <group ref={dust} position={[0, 0.3, -2.3]}>
          <Sparkles count={16} size={7} scale={[2.0, 0.6, 1.2]} color="#c8a572" speed={1.3} opacity={0.6} />
        </group>
      </group>
      <Speaker kind="tractor" y={3.4} />
    </group>
  );
}

/* ---------------- espantalho ---------------- */
export function Scarecrow({ position }: { position: [number, number, number] }) {
  const g = useRef<THREE.Group>(null!);
  const flap = useRef<THREE.Group>(null!);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const w = 0.03 + env.wind * 0.14;
    g.current.rotation.z = Math.sin(t * 1.6) * w;
    g.current.rotation.x = Math.sin(t * 1.1 + 1) * w * 0.4;
    flap.current.rotation.x = Math.sin(t * 3.1) * (0.1 + env.wind * 0.5);
  });
  return (
    <group position={position} rotation={[0, -0.5, 0]}>
      <group ref={g}>
        <mesh castShadow position={[0, 1.0, 0]} geometry={cyl(0.035, 0.045, 2.0, 6)} material={mat("#6b4a2c")} />
        <mesh castShadow position={[0, 1.58, 0]} geometry={box(1.5, 0.06, 0.06)} material={mat("#6b4a2c")} />
        <mesh castShadow position={[0, 1.3, 0]} geometry={box(0.5, 0.62, 0.22)} material={mat("#a54a3a")} />
        <mesh castShadow position={[0, 1.52, 0]} geometry={box(1.25, 0.15, 0.14)} material={mat("#a54a3a")} />
        <group ref={flap} position={[0, 1.0, 0]}>
          <mesh position={[0, -0.08, 0]} geometry={box(0.5, 0.18, 0.23)} material={mat("#8e3a2d")} />
        </group>
        {[0.66, -0.66].map((x) => (
          <mesh key={x} position={[x, 1.52, 0]} rotation={[0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2]} geometry={cone(0.08, 0.2, 5)} material={mat("#d9b95a", 1)} />
        ))}
        {[0.12, -0.12, 0].map((x) => (
          <mesh key={x} position={[x, 0.95, 0.05]} rotation={[0.1, 0, x * 2]} geometry={cone(0.05, 0.25, 4)} material={mat("#d9b95a", 1)} />
        ))}
        <mesh castShadow position={[0, 1.88, 0]} geometry={sph(0.17, 8, 7)} material={mat("#cdb88a", 1)} />
        <mesh position={[0.06, 1.9, 0.15]} geometry={sph(0.02, 5, 4)} material={mat("#111", 0.4)} />
        <mesh position={[-0.06, 1.9, 0.15]} geometry={sph(0.02, 5, 4)} material={mat("#111", 0.4)} />
        <mesh position={[0, 1.82, 0.16]} geometry={box(0.12, 0.015, 0.01)} material={mat("#111", 0.4)} />
        <mesh position={[0, 2.03, 0]} geometry={cyl(0.34, 0.34, 0.03, 14)} material={mat("#5a4630", 1)} />
        <mesh position={[0, 2.12, 0]} geometry={cyl(0.16, 0.2, 0.18, 10)} material={mat("#5a4630", 1)} />
        {[0.58, -0.58].map((x) => (
          <group key={x} position={[x, 1.7, 0]}>
            <mesh position={[0, 0.05, 0]} scale={[1, 0.8, 1.7]} geometry={sph(0.075, 6, 5)} material={mat("#16161a", 0.7)} />
            <mesh position={[0, 0.1, 0.1]} geometry={sph(0.045, 6, 5)} material={mat("#16161a", 0.7)} />
            <mesh position={[0, 0.09, 0.16]} rotation={[Math.PI / 2, 0, 0]} geometry={cone(0.015, 0.06, 4)} material={mat("#d9a030")} />
          </group>
        ))}
      </group>
    </group>
  );
}
