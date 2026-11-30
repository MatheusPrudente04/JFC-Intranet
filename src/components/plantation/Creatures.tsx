"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { COOP, HOUSE, PASTURE, POND, SHELTER } from "./layout";
import { categoryNow, fx } from "./fx";
import type { Category } from "./fx";
import { clamp, lerp } from "./terrain";
import { loopCurve } from "./Terrain";
import { getMats } from "./Buildings";
import { merge, paint, place } from "./geo";
import { radialTexture } from "./materials";

const lerpAngle = (a: number, b: number, t: number) => {
  const d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + d * t;
};
const rnd = Math.random;

/* ============================================================
   FALAS — raras, aleatórias e dependentes do clima real
   (nenhum clique: ninguém é interativo)
   ============================================================ */
export type Lines = Partial<Record<Category, string[]>>;
const texCache = new Map<string, THREE.CanvasTexture>();
function bubbleTex(text: string) {
  let t = texCache.get(text);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const x = c.getContext("2d")!;
  x.fillStyle = "rgba(255,255,255,0.96)";
  x.strokeStyle = "rgba(20,50,30,0.25)";
  x.lineWidth = 3;
  const r = 46;
  const px = 14;
  const py = 10;
  const w = 484;
  const h = 112;
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
  x.fill();
  x.stroke();
  x.beginPath();
  x.moveTo(226, py + h - 1);
  x.lineTo(256, 154);
  x.lineTo(290, py + h - 1);
  x.closePath();
  x.fill();
  let size = 54;
  x.font = `800 ${size}px 'Segoe UI', system-ui, sans-serif`;
  while (x.measureText(text).width > 440 && size > 22) {
    size -= 2;
    x.font = `800 ${size}px 'Segoe UI', system-ui, sans-serif`;
  }
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillStyle = "#173a1e";
  x.fillText(text, 256, 66);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(text, t);
  return t;
}

let lastSpeak = 0;
const wetCat = (c: Category) => c === "storm" || c === "rain" || c === "snow";
const tv = new THREE.Vector3();

export function Talker({ lines, y = 2.2 }: { lines: Lines; y?: number }) {
  const spr = useRef<THREE.Sprite>(null!);
  const st = useRef({ next: 35 + rnd() * 100, t: -1, cat: "clear" as Category });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const o = st.current;
    const sp = spr.current;
    const cat = categoryNow();
    if (cat !== o.cat) {
      if (wetCat(cat) && o.t < 0) o.next = Math.min(o.next, 10 + rnd() * 35);
      o.cat = cat;
    }
    if (o.t < 0) {
      sp.visible = false;
      o.next -= dt;
      if (o.next > 0) return;
      let vis = true;
      let p: THREE.Object3D | null = sp.parent;
      while (p) {
        if (!p.visible) vis = false;
        p = p.parent;
      }
      if (!vis || performance.now() - lastSpeak < 9000) {
        o.next = 5 + rnd() * 10;
        return;
      }
      const pool = lines[cat] ?? (cat === "night" || cat === "hot" || cat === "cold" ? lines.clear : undefined);
      if (!pool?.length) {
        o.next = 40 + rnd() * 40;
        return;
      }
      const text = pool[Math.floor(rnd() * pool.length)];
      const mat = sp.material as THREE.SpriteMaterial;
      mat.map = bubbleTex(text);
      mat.needsUpdate = true;
      o.t = 0;
      lastSpeak = performance.now();
      sp.visible = true;
    } else {
      o.t += dt;
      const D = 4.6;
      const mat = sp.material as THREE.SpriteMaterial;
      mat.opacity = Math.min(1, o.t / 0.3) * Math.min(1, (D - o.t) / 0.6);
      sp.getWorldPosition(tv);
      const k = clamp(tv.distanceTo(state.camera.position) * 0.05, 1.2, 4.5);
      sp.scale.set(k * 3.2, k, 1);
      sp.position.y = y + k * 0.5 + o.t * 0.04;
      if (o.t > D) {
        o.t = -1;
        sp.visible = false;
        o.next = wetCat(categoryNow()) ? 22 + rnd() * 40 : 70 + rnd() * 130;
      }
    }
  });

  return (
    <sprite ref={spr} position={[0, y, 0]} visible={false} renderOrder={30}>
      <spriteMaterial transparent depthWrite={false} depthTest={false} />
    </sprite>
  );
}

const L = {
  farmer: {
    clear: ["Que dia lindo para o plantio! 🌱", "O milharal está um espetáculo!", "Bom dia, pessoal! ☀️"],
    rain: ["Que chuva boa para a terra! 🌧️", "Hora de abrir o guarda-chuva!", "O milho agradece essa água!"],
    storm: ["Eita, que temporal! ⛈️", "Todo mundo pra dentro!", "Que trovão!"],
    snow: ["Neve por aqui?! ❄️", "Nunca vi isso na lavoura!"],
    fog: ["Que neblina hoje...", "Quase não enxergo a plantação!"],
    night: ["Já é noite, hora de descansar 🌙"],
    hot: ["Haja calor! ☀️", "Preciso de uma sombra!"],
    cold: ["Que friozinho! 🧣"],
  } as Lines,
  woman: {
    clear: ["As hortaliças estão lindas! 🥬", "Que cheirinho de campo!"],
    rain: ["Nem precisa regar hoje! 🌧️", "Choveu na hora certa!"],
    storm: ["Vem tempestade! ⛈️", "Corre pra casa!"],
    snow: ["Que frio de lavar a alma! ❄️"],
    fog: ["A neblina cobriu tudo..."],
    hot: ["Preciso de água fresca! 💧"],
    cold: ["Brrr, que frio! 🧣"],
  } as Lines,
  driver: {
    clear: ["Trator em dia! 🚜"],
    rain: ["Estrada escorregadia hoje! 🌧️"],
    storm: ["Que temporal! ⛈️", "Chuva forte demais!"],
    fog: ["Cuidado na estrada, neblina!"],
    night: ["Faróis ligados! 🌙"],
  } as Lines,
  tractor: {
    fog: ["BEEP BEEP! 🚜"],
    storm: ["BEEP! BEEP! ⛈️"],
    rain: ["BEEP! 🚜"],
    clear: ["BEEP! 🚜"],
  } as Lines,
  cow: {
    clear: ["Muuu! 🐄", "Muuuuu~ 🌿"],
    rain: ["Muuu... tá molhado! 🌧️"],
    storm: ["MUUUU! 😨", "Muuu! Que trovão!"],
    snow: ["Muuu... que frio! ❄️"],
    fog: ["Muuu? Cadê todo mundo?"],
    night: ["Muuu... zzz 🌙"],
    hot: ["Muuu... que calor! ☀️"],
  } as Lines,
  sheep: {
    clear: ["Mééé! 🐑", "Méééé~"],
    rain: ["Mééé! Lã molhada! 🌧️"],
    storm: ["MÉÉÉ! 😱"],
    snow: ["Mééé... quentinha na lã ❄️"],
    hot: ["Mééé... calor! ☀️"],
  } as Lines,
  pig: {
    clear: ["Óinc óinc! 🐖"],
    rain: ["Óinc! Lama boa! 🌧️"],
    storm: ["ÓINC!! 😨"],
    hot: ["Óinc... calor! ☀️"],
  } as Lines,
  horse: {
    clear: ["Iiirrrr! 🐴"],
    rain: ["Frrrr... chuva! 🌧️"],
    storm: ["IIIRRR!! ⚡"],
    snow: ["Frrr... frio! ❄️"],
  } as Lines,
  dog: {
    clear: ["Au au! 🐶", "Au! Au!"],
    rain: ["Au! Tá chovendo! 🌧️"],
    storm: ["Auuuu... 😰"],
    night: ["Au! Quem vem lá? 🌙"],
    snow: ["Au! Neve! ❄️"],
  } as Lines,
  chicken: {
    clear: ["Có có có! 🐔", "Cocoricó!"],
    rain: ["Cócócó... molhei! 🌧️"],
    storm: ["CÓCÓCÓÓÓ! 😱"],
    snow: ["Có... que frio! ❄️"],
  } as Lines,
  duck: {
    clear: ["Quá quá! 🦆"],
    rain: ["Quá! Adoro chuva! 🌧️"],
    storm: ["QUÁÁ! ⚡"],
    fog: ["Quá... neblina..."],
  } as Lines,
};

/* ============================================================
   MATERIAIS / GEOMETRIAS COMPARTILHADAS
   ============================================================ */
const mcache = new Map<string, THREE.MeshStandardMaterial>();
const M = (c: string, rough = 0.85) => {
  const k = c + rough;
  let m = mcache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: c, roughness: rough });
    mcache.set(k, m);
  }
  return m;
};
let _g: any;
const G = () =>
  (_g ??= {
    thigh: new THREE.CapsuleGeometry(0.08, 0.3, 4, 8),
    shin: new THREE.CapsuleGeometry(0.068, 0.3, 4, 8),
    boot: new THREE.BoxGeometry(0.14, 0.1, 0.27),
    torso: new THREE.CapsuleGeometry(0.16, 0.27, 4, 10),
    uarm: new THREE.CapsuleGeometry(0.05, 0.2, 4, 8),
    farm: new THREE.CapsuleGeometry(0.045, 0.2, 4, 8),
    hand: new THREE.SphereGeometry(0.05, 8, 6),
    head: new THREE.SphereGeometry(0.115, 14, 10),
    sph: new THREE.SphereGeometry(1, 16, 12),
    sph8: new THREE.SphereGeometry(1, 8, 6),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
    cone: new THREE.ConeGeometry(1, 1, 8),
  });

/* ============================================================
   PESSOAS
   ============================================================ */
interface Look {
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  boots: string;
  hat: "straw" | "cap" | "none";
  hatColor: string;
  female?: boolean;
}
interface PState {
  act: "idle" | "walk" | "hoe" | "water" | "wave" | "sit";
  phase: number;
  umbrella: boolean;
}

function Person({ look, ctl, tool, lines, scale = 1 }: { look: Look; ctl: React.RefObject<PState>; tool?: "hoe" | "can"; lines: Lines; scale?: number }) {
  const R = useRef<Record<string, any>>({});
  const set = (k: string) => (el: any) => {
    R.current[k] = el;
  };
  const g = G();

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const r = R.current;
    const c = ctl.current!;
    const t = st.clock.elapsedTime;
    const k = 1 - Math.exp(-dt * 10);
    const E = (o: THREE.Object3D | undefined, ax: "x" | "y" | "z", v: number) => {
      if (o) o.rotation[ax] += (v - o.rotation[ax]) * k;
    };
    let legL = 0, legR = 0, shL = 0, shR = 0, aL = 0, aR = 0, eL = -0.12, eR = -0.12, aRz = -0.06, aLz = 0.06;
    let tX = 0, tY = 0, hY = Math.sin(t * 0.37) * 0.35 * (c.act === "idle" ? 1 : 0.2), hipY = 0.95, toolX = 0.9;
    const s = Math.sin(c.phase);
    const umb = c.umbrella && c.act !== "sit";
    switch (c.act) {
      case "walk":
        legL = s * 0.75; legR = -s * 0.75;
        shL = Math.max(0, -Math.cos(c.phase)) * 0.95; shR = Math.max(0, Math.cos(c.phase)) * 0.95;
        aL = -s * 0.6; aR = s * 0.6; eL = eR = -0.3;
        hipY = 0.95 + Math.abs(Math.cos(c.phase)) * 0.035; tY = s * 0.1; tX = 0.04;
        break;
      case "hoe": {
        const w = Math.sin(t * 3.1);
        tX = 0.42 + 0.12 * w;
        aR = aL = -0.5 - 0.75 * (0.5 + 0.5 * w);
        eR = eL = -0.45; aRz = -0.1; aLz = 0.1; hY = 0;
        break;
      }
      case "water": {
        tX = 0.12; aR = -1.25; eR = -0.35; hY = Math.sin(t * 0.5) * 0.4; toolX = 0.9 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.9));
        break;
      }
      case "wave":
        aRz = -2.55; aR = 0; eR = Math.sin(t * 9) * 0.6 - 0.5; hY = 0.3;
        break;
      case "sit":
        legL = legR = -1.5; shL = shR = 1.5; aL = aR = -0.85; eL = eR = -0.6; hY = Math.sin(t * 0.5) * 0.4; hipY = 0.95;
        break;
      default:
        tX = Math.sin(t * 1.3) * 0.01;
    }
    if (umb) {
      aR = -0.5; aRz = -0.35; eR = -1.65;
    }
    E(r.legL, "x", legL); E(r.legR, "x", legR);
    E(r.shinL, "x", shL); E(r.shinR, "x", shR);
    E(r.armL, "x", aL); E(r.armR, "x", aR);
    E(r.armL, "z", aLz); E(r.armR, "z", aRz);
    E(r.foreL, "x", eL); E(r.foreR, "x", eR);
    E(r.torso, "x", tX); E(r.torso, "y", tY);
    E(r.head, "y", hY);
    if (r.hips) r.hips.position.y += (hipY - r.hips.position.y) * k;
    if (r.umb) r.umb.visible = umb;
    if (r.hoe) r.hoe.visible = tool === "hoe" && c.act === "hoe" && !umb;
    if (r.can) {
      r.can.visible = tool === "can" && !umb;
      r.can.rotation.x = c.act === "water" ? toolX : 0.1;
    }
  });

  const skin = M(look.skin);
  return (
    <group scale={scale}>
      <group ref={set("hips")} position={[0, 0.95, 0]}>
        {[1, -1].map((sd) => (
          <group key={sd} ref={set(sd > 0 ? "legL" : "legR")} position={[sd * 0.1, 0, 0]}>
            <mesh geometry={g.thigh} material={M(look.pants)} position={[0, -0.23, 0]} castShadow />
            <group ref={set(sd > 0 ? "shinL" : "shinR")} position={[0, -0.46, 0]}>
              <mesh geometry={g.shin} material={M(look.pants)} position={[0, -0.22, 0]} castShadow />
              <mesh geometry={g.boot} material={M(look.boots)} position={[0, -0.45, 0.05]} />
            </group>
          </group>
        ))}
        {look.female && (
          <mesh position={[0, -0.12, 0]} material={M(look.pants === "#3b5a82" ? "#8a4b6a" : look.pants)} castShadow>
            <cylinderGeometry args={[0.17, 0.3, 0.4, 14]} />
          </mesh>
        )}
        <group ref={set("torso")}>
          <mesh geometry={g.torso} material={M(look.shirt)} position={[0, 0.28, 0]} scale={[1, 1, 0.64]} castShadow />
          <mesh position={[0, 0.62, 0]} material={skin}>
            <cylinderGeometry args={[0.045, 0.05, 0.1, 8]} />
          </mesh>
          <group ref={set("head")} position={[0, 0.7, 0]}>
            <mesh geometry={g.head} material={skin} position={[0, 0.12, 0]} castShadow />
            {[0.04, -0.04].map((x) => (
              <mesh key={x} geometry={g.sph8} material={M("#1b1410")} position={[x, 0.14, 0.104]} scale={0.014} />
            ))}
            <mesh geometry={g.sph8} material={skin} position={[0, 0.115, 0.115]} scale={0.02} />
            <mesh geometry={g.sph} material={M(look.hair)} position={[0, 0.16, -0.025]} scale={[0.12, 0.105, 0.115]} />
            {look.female && (
              <mesh geometry={g.sph} material={M(look.hair)} position={[0, 0.07, -0.13]} scale={[0.045, 0.1, 0.045]} />
            )}
            {look.hat === "straw" && (
              <group position={[0, 0.235, 0]}>
                <mesh material={M(look.hatColor, 1)} castShadow>
                  <cylinderGeometry args={[0.31, 0.31, 0.012, 20]} />
                </mesh>
                <mesh material={M(look.hatColor, 1)} position={[0, 0.05, 0]}>
                  <cylinderGeometry args={[0.125, 0.135, 0.1, 14]} />
                </mesh>
                <mesh material={M("#5a3a22")} position={[0, 0.02, 0]}>
                  <cylinderGeometry args={[0.137, 0.137, 0.025, 14]} />
                </mesh>
              </group>
            )}
            {look.hat === "cap" && (
              <group position={[0, 0.22, 0]}>
                <mesh geometry={g.sph} material={M(look.hatColor)} scale={[0.125, 0.09, 0.125]} />
                <mesh geometry={g.box} material={M(look.hatColor)} position={[0, -0.02, 0.13]} scale={[0.17, 0.015, 0.12]} />
              </group>
            )}
          </group>
          {[1, -1].map((sd) => (
            <group key={sd} ref={set(sd > 0 ? "armL" : "armR")} position={[sd * 0.22, 0.5, 0]}>
              <mesh geometry={g.uarm} material={M(look.shirt)} position={[0, -0.15, 0]} castShadow />
              <group ref={set(sd > 0 ? "foreL" : "foreR")} position={[0, -0.3, 0]}>
                <mesh geometry={g.farm} material={skin} position={[0, -0.14, 0]} />
                <mesh geometry={g.hand} material={skin} position={[0, -0.3, 0]} />
                {sd < 0 && (
                  <>
                    <group ref={set("hoe")} position={[0, -0.3, 0]} rotation={[0.9, 0, 0]} visible={false}>
                      <mesh geometry={g.cyl} material={M("#7a5a3c")} position={[0, -0.25, 0]} scale={[0.02, 1.3, 0.02]} />
                      <mesh geometry={g.box} material={M("#7d858c", 0.5)} position={[0, -0.92, 0.08]} scale={[0.2, 0.04, 0.17]} />
                    </group>
                    <group ref={set("can")} position={[0, -0.32, 0.05]} visible={false}>
                      <mesh geometry={g.cyl} material={M("#3f7f9a", 0.5)} position={[0, -0.12, 0]} scale={[0.1, 0.24, 0.1]} />
                      <mesh geometry={g.cyl} material={M("#3f7f9a", 0.5)} position={[0, -0.12, 0.2]} rotation={[1.1, 0, 0]} scale={[0.015, 0.34, 0.015]} />
                    </group>
                  </>
                )}
              </group>
            </group>
          ))}
          <group ref={set("umb")} position={[-0.2, 0.9, 0.05]} visible={false} rotation={[0.1, 0, 0.12]}>
            <mesh geometry={g.cyl} material={M("#3a3a3a")} position={[0, 0.2, 0]} scale={[0.012, 1.1, 0.012]} />
            <mesh position={[0, 0.78, 0]} material={new THREE.MeshStandardMaterial({ color: look.female ? "#c2365a" : "#2f5da8", side: THREE.DoubleSide, roughness: 0.7 })} castShadow>
              <sphereGeometry args={[0.65, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2.2]} />
            </mesh>
          </group>
        </group>
      </group>
      <Talker lines={lines} y={2.05} />
    </group>
  );
}

const LOOKS: Record<string, Look> = {
  man: { shirt: "#a8452f", pants: "#3b5a82", skin: "#d9a37a", hair: "#3b2a1c", boots: "#4a3322", hat: "straw", hatColor: "#d9bd72" },
  woman: { shirt: "#4d8f8a", pants: "#7b3f63", skin: "#eac09a", hair: "#7a3f1d", boots: "#5a3a26", hat: "straw", hatColor: "#e6cf8a", female: true },
  rancher: { shirt: "#e6e1c9", pants: "#5a4630", skin: "#c58b64", hair: "#222222", boots: "#2f2a24", hat: "cap", hatColor: "#2f4f2f" },
  driver: { shirt: "#2f6f9a", pants: "#3a3a46", skin: "#e0b28c", hair: "#5a3a22", boots: "#222222", hat: "cap", hatColor: "#c0392b" },
};

/** Fazendeiro autônomo: caminha, trabalha, acena raramente e se abriga em tempestade/noite */
function Farmer({
  look, tool, lines, speed = 1.1, home, spots, work, door, route,
}: {
  look: Look; tool?: "hoe" | "can"; lines: Lines; speed?: number;
  home: [number, number];
  spots: () => [number, number];
  work?: { pick: () => [number, number]; yaw: number; chance: number };
  door: [number, number];
  route: (x: number, z: number) => [number, number][];
}) {
  const g = useRef<THREE.Group>(null!);
  const ctl = useRef<PState>({ act: "idle", phase: 0, umbrella: false });
  const o = useRef({
    mode: "idle" as "idle" | "walk" | "work" | "wave" | "inside",
    timer: 1 + rnd() * 4,
    queue: [] as [number, number][],
    yaw: 0,
    sheltering: false,
    workYaw: 0,
    afterWalk: "idle" as "idle" | "work",
    init: false,
  });

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const s = fx.s;
    const a = o.current;
    const grp = g.current;
    const p = grp.position;
    if (!a.init) {
      a.init = true;
      p.set(home[0], 0, home[1]);
    }
    const c = ctl.current;
    const shelter = s.storm > 0.4 || s.rain > 0.6 || s.snow > 0.75 || s.night > 0.85;
    c.umbrella = s.rain > 0.25 && !shelter;

    if (shelter && !a.sheltering) {
      a.sheltering = true;
      if (a.mode !== "inside") {
        a.queue = [...route(p.x, p.z), door];
        a.mode = "walk";
        a.afterWalk = "idle";
      }
    } else if (!shelter && a.sheltering) {
      a.sheltering = false;
      if (a.mode === "inside") {
        grp.visible = true;
        p.set(door[0], 0, door[1]);
        a.queue = [...route(home[0], home[1])].reverse().concat([home]);
        a.mode = "walk";
        a.afterWalk = "idle";
      } else a.mode = "idle";
    }
    if (a.mode === "inside") return;

    if (a.mode === "idle" || a.mode === "wave") {
      c.act = a.mode === "wave" ? "wave" : "idle";
      a.timer -= dt;
      if (a.timer <= 0 && !a.sheltering) {
        const r = rnd();
        if (work && r < work.chance) {
          const w = work.pick();
          a.queue = [w];
          a.afterWalk = "work";
        } else if (r < 0.9) {
          a.queue = [spots()];
          a.afterWalk = "idle";
        } else {
          a.mode = "wave";
          a.timer = 3;
          return;
        }
        a.mode = "walk";
      } else if (a.timer <= 0) a.timer = 5;
    } else if (a.mode === "work") {
      c.act = "hoe";
      if (tool === "can") c.act = "water";
      a.yaw = lerpAngle(a.yaw, a.workYaw, 1 - Math.exp(-dt * 4));
      a.timer -= dt;
      if (a.timer <= 0) {
        a.mode = "idle";
        a.timer = 1 + rnd() * 3;
      }
    } else if (a.mode === "walk") {
      const tgt = a.queue[0];
      if (!tgt) {
        a.mode = a.afterWalk === "work" ? "work" : "idle";
        a.timer = a.mode === "work" ? 9 + rnd() * 9 : 3 + rnd() * 8;
        if (a.sheltering && a.mode === "idle") {
          a.mode = "inside";
          grp.visible = false;
        }
        a.workYaw = work?.yaw ?? 0;
      } else {
        const dx = tgt[0] - p.x;
        const dz = tgt[1] - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.2) a.queue.shift();
        else {
          c.act = "walk";
          const sp = speed * (a.sheltering ? 1.5 : 1) * (1 - 0.25 * s.rain);
          a.yaw = lerpAngle(a.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 6));
          p.x += Math.sin(a.yaw) * sp * dt;
          p.z += Math.cos(a.yaw) * sp * dt;
          c.phase += sp * dt * 4.7;
        }
      }
    }
    grp.rotation.y = a.yaw;
  });

  return (
    <group ref={g}>
      <Person look={look} ctl={ctl} tool={tool} lines={lines} />
    </group>
  );
}

/* ============================================================
   ANIMAIS — IA de passeio (vagar / pastar / abrigar-se)
   ============================================================ */
interface WanderCfg {
  rect: [number, number, number, number];
  speed: number;
  stride: number;
  shelter?: [number, number];
  shelterR?: number;
  graze?: number;
  ellipse?: { x: number; z: number; rx: number; rz: number };
}
function useWander(g: React.RefObject<THREE.Group | null>, c: WanderCfg) {
  const st = useRef({
    mode: "idle" as "idle" | "walk" | "graze",
    timer: rnd() * 4,
    tx: 0, tz: 0, v: 0,
    yaw: rnd() * 6.28,
    phase: rnd() * 6,
    sheltered: false,
    graze: 0,
    init: false,
  });
  const pick = (): [number, number] => {
    if (c.ellipse) {
      const a = rnd() * 6.283;
      const r = Math.sqrt(rnd()) * 0.8;
      return [c.ellipse.x + Math.cos(a) * r * c.ellipse.rx, c.ellipse.z + Math.sin(a) * r * c.ellipse.rz];
    }
    return [lerp(c.rect[0], c.rect[1], rnd()), lerp(c.rect[2], c.rect[3], rnd())];
  };
  return (dt: number) => {
    const o = st.current;
    const g0 = g.current;
    if (!g0) return o;
    const s = fx.s;
    if (!o.init) {
      o.init = true;
      const [x, z] = pick();
      g0.position.set(x, g0.position.y, z);
    }
    const stormy = s.storm > 0.4 || s.rain > 0.75 || s.snow > 0.8;
    if (c.shelter) {
      if (stormy && !o.sheltered) {
        o.sheltered = true;
        o.mode = "walk";
        const a = rnd() * 6.28;
        const r = rnd() * (c.shelterR ?? 2.5);
        o.tx = c.shelter[0] + Math.cos(a) * r;
        o.tz = c.shelter[1] + Math.sin(a) * r * 0.6;
      }
      if (!stormy && o.sheltered) {
        o.sheltered = false;
        o.mode = "idle";
        o.timer = rnd() * 6;
      }
    }
    const p = g0.position;
    if (o.mode !== "walk") {
      o.timer -= dt;
      o.v *= Math.exp(-dt * 6);
      o.graze += ((o.mode === "graze" ? 1 : 0) - o.graze) * (1 - Math.exp(-dt * 3));
      if (o.timer <= 0) {
        if (o.sheltered) {
          o.mode = "idle";
          o.timer = 4 + rnd() * 8;
        } else {
          const r = rnd();
          if (r < (c.graze ?? 0.4)) {
            o.mode = "graze";
            o.timer = 5 + rnd() * 10;
          } else if (r < 0.8) {
            o.mode = "walk";
            [o.tx, o.tz] = pick();
          } else {
            o.mode = "idle";
            o.timer = 2 + rnd() * 6;
          }
        }
      }
    } else {
      o.graze += (0 - o.graze) * (1 - Math.exp(-dt * 4));
      const dx = o.tx - p.x;
      const dz = o.tz - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.3) {
        o.mode = "idle";
        o.timer = 1 + rnd() * 4;
      } else {
        const sp = c.speed * (o.sheltered ? 1.4 : 1);
        o.v += (sp - o.v) * (1 - Math.exp(-dt * 3));
        o.yaw = lerpAngle(o.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 4));
        p.x += Math.sin(o.yaw) * o.v * dt;
        p.z += Math.cos(o.yaw) * o.v * dt;
      }
    }
    o.phase += o.v * dt * c.stride;
    g0.rotation.y = o.yaw;
    return o;
  };
}

type Sp = "cow" | "sheep" | "pig" | "horse" | "dog";
const SPEC: Record<Sp, any> = {
  cow: { bodyY: 1.15, br: [0.46, 0.5, 0.95], hipY: 0.8, legR: 0.075, legX: 0.24, legZ: 0.62, body: "#f1efe8", leg: "#f1efe8", hoof: "#2a2420", neck: [0, 1.4, 0.8], neckLen: 0.55, neckR: 0.15, nb: 0.3, ng: 1.4, headR: [0.2, 0.21, 0.3], head: "#f1efe8", stride: 5, speed: 0.7, amp: 0.5 },
  sheep: { bodyY: 0.78, br: [0.34, 0.32, 0.5], hipY: 0.5, legR: 0.04, legX: 0.17, legZ: 0.3, body: "#eee9dd", leg: "#2e2a28", hoof: "#1a1614", neck: [0, 0.92, 0.44], neckLen: 0.2, neckR: 0.08, nb: 0.1, ng: 1.2, headR: [0.1, 0.13, 0.2], head: "#2e2a28", stride: 7.5, speed: 0.6, amp: 0.55 },
  pig: { bodyY: 0.58, br: [0.3, 0.3, 0.52], hipY: 0.34, legR: 0.055, legX: 0.17, legZ: 0.3, body: "#eaa7a0", leg: "#e29a93", hoof: "#4a3a35", neck: [0, 0.62, 0.46], neckLen: 0.12, neckR: 0.13, nb: 0.25, ng: 0.95, headR: [0.16, 0.17, 0.23], head: "#eaa7a0", stride: 8, speed: 0.6, amp: 0.55 },
  horse: { bodyY: 1.28, br: [0.34, 0.4, 0.82], hipY: 0.95, legR: 0.055, legX: 0.2, legZ: 0.58, body: "#7a4a2a", leg: "#6d4024", hoof: "#1a1512", neck: [0, 1.5, 0.68], neckLen: 0.75, neckR: 0.13, nb: -0.85, ng: 1.2, headR: [0.11, 0.15, 0.34], head: "#7a4a2a", stride: 4, speed: 0.9, amp: 0.5 },
  dog: { bodyY: 0.46, br: [0.14, 0.17, 0.34], hipY: 0.32, legR: 0.03, legX: 0.1, legZ: 0.22, body: "#b8793d", leg: "#b8793d", hoof: "#efe6d4", neck: [0, 0.55, 0.28], neckLen: 0.16, neckR: 0.07, nb: -0.35, ng: 0.9, headR: [0.08, 0.09, 0.14], head: "#b8793d", stride: 12, speed: 1.7, amp: 0.7 },
};

function Quadruped({ sp, rect, shelter, scale = 1, lines, variant = 0 }: { sp: Sp; rect: [number, number, number, number]; shelter?: [number, number]; scale?: number; lines: Lines; variant?: number }) {
  const S = SPEC[sp];
  const g = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const neck = useRef<THREE.Group>(null!);
  const headG = useRef<THREE.Group>(null!);
  const tail = useRef<THREE.Group>(null!);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const seed = useMemo(() => rnd() * 100, []);
  const gm = G();
  const step = useWander(g, { rect, speed: S.speed * scale, stride: S.stride / scale, shelter, shelterR: 3, graze: sp === "dog" ? 0.1 : 0.45 });
  const wool = useMemo(() => {
    if (sp !== "sheep") return [];
    return Array.from({ length: 20 }, () => {
      const th = rnd() * 6.283;
      const ph = Math.acos(rnd() * 1.6 - 0.8);
      return [Math.sin(ph) * Math.cos(th) * 0.3, Math.cos(ph) * 0.28, Math.sin(ph) * Math.sin(th) * 0.45, 0.15 + rnd() * 0.07] as [number, number, number, number];
    });
  }, [sp]);
  const col = useMemo(() => {
    if (sp === "horse") return ["#7a4a2a", "#3a2a22", "#c9a46a"][variant % 3];
    if (sp === "pig") return ["#eaa7a0", "#d98f88"][variant % 2];
    return S.body;
  }, [sp, variant, S.body]);
  const dark = sp === "horse" ? "#1c1511" : "#222222";

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const o = step(dt);
    const t = st.clock.elapsedTime + seed;
    const mv = clamp(o.v / (S.speed * scale));
    const offs = [0, Math.PI, Math.PI, 0];
    legs.current.forEach((l, i) => {
      if (l) l.rotation.x = Math.sin(o.phase + offs[i]) * S.amp * mv;
    });
    body.current.position.y = S.bodyY + Math.abs(Math.sin(o.phase)) * 0.025 * mv;
    body.current.rotation.x = o.graze * 0.05;
    const graze = o.graze;
    const head = Math.sin(t * 1.1) * 0.03 + Math.sin(o.phase * 2) * 0.03 * mv;
    neck.current.rotation.x = lerp(S.nb + head, S.ng, graze);
    headG.current.rotation.x = graze * 0.45 + (graze > 0.5 ? Math.sin(t * 5) * 0.04 : 0);
    if (tail.current) {
      tail.current.rotation.z = sp === "dog" ? Math.sin(t * (6 + mv * 8)) * 0.6 : Math.sin(t * 1.6) * 0.2;
      tail.current.rotation.x = sp === "dog" ? -0.9 : sp === "pig" ? -0.6 : 0.12 + Math.sin(t * 1.3) * 0.08;
    }
  });

  const H = S.headR as [number, number, number];
  const lx = S.legX as number;
  const lz = S.legZ as number;
  const legPos: [number, number][] = [[lx, lz], [-lx, lz], [lx, -lz], [-lx, -lz]];

  return (
    <group ref={g} scale={scale}>
      <group ref={body} position={[0, S.bodyY, 0]}>
        <mesh geometry={gm.sph} material={M(col, 0.9)} scale={S.br} castShadow receiveShadow />
        {sp === "cow" &&
          ([
            [0.42, 0.15, 0.3, 0.25, 0.8, 0.9], [-0.43, -0.05, -0.2, 0.28, 0.8, 0.9], [0.2, 0.48, -0.4, 0.26, 0.25, 0.9],
            [-0.25, 0.46, 0.45, 0.22, 0.25, 0.9], [0.44, -0.12, -0.55, 0.2, 0.8, 0.9], [-0.4, 0.1, 0.65, 0.2, 0.8, 0.9],
          ] as number[][]).map(([x, y, z, r, sx, sz], i) => (
            <mesh key={i} geometry={gm.sph8} material={M("#1f1f22", 0.95)} position={[x, y, z]} scale={Math.abs(x) > 0.3 ? [r * 0.3, r * sx, r * sz] : [r * sz, r * 0.3, r * sx + 0.03]} />
          ))}
        {sp === "sheep" && wool.map(([x, y, z, r], i) => <mesh key={i} geometry={gm.sph8} material={M("#f1ede2", 1)} position={[x, y, z]} scale={r} castShadow />)}
        {sp === "horse" && <mesh geometry={gm.box} material={M(dark)} position={[0, 0.38, 0.5]} scale={[0.04, 0.1, 0.5]} />}
      </group>
      {legPos.map(([x, z], i) => (
        <group key={i} ref={(el) => { legs.current[i] = el; }} position={[x, S.hipY, z]}>
          <mesh geometry={gm.cyl} material={M(S.leg)} position={[0, -S.hipY / 2 + 0.03, 0]} scale={[S.legR, S.hipY - 0.06, S.legR]} castShadow />
          <mesh geometry={gm.cyl} material={M(S.hoof)} position={[0, -S.hipY + 0.05, 0]} scale={[S.legR * 1.15, 0.1, S.legR * 1.15]} />
        </group>
      ))}
      <group ref={neck} position={S.neck}>
        <mesh geometry={gm.cyl} material={M(col)} position={[0, 0, S.neckLen / 2]} rotation={[Math.PI / 2, 0, 0]} scale={[S.neckR, S.neckLen, S.neckR]} castShadow />
        {sp === "horse" && <mesh geometry={gm.box} material={M(dark)} position={[0, S.neckR * 0.95, S.neckLen / 2 - 0.05]} scale={[0.035, 0.12, S.neckLen]} />}
        <group ref={headG} position={[0, 0, S.neckLen]}>
          <mesh geometry={gm.sph} material={M(sp === "sheep" ? "#2e2a28" : col)} position={[0, -0.02, H[2] * 0.55]} scale={H} castShadow />
          {[1, -1].map((sd) => (
            <group key={sd}>
              <mesh geometry={gm.sph8} material={M("#101010", 0.4)} position={[sd * H[0] * 0.92, H[1] * 0.3, H[2] * 0.45]} scale={0.026} />
              <mesh
                geometry={gm.sph8}
                material={M(sp === "sheep" ? "#2e2a28" : sp === "dog" ? "#7a4a22" : col)}
                position={[sd * H[0] * (sp === "sheep" ? 1.5 : 0.85), H[1] * (sp === "dog" ? 0.5 : 0.85), H[2] * 0.12]}
                scale={sp === "pig" ? [0.1, 0.03, 0.14] : sp === "dog" ? [0.03, 0.09, 0.05] : sp === "sheep" ? [0.12, 0.03, 0.06] : [0.05, 0.09, 0.035]}
                rotation={[sp === "pig" ? 0.9 : 0, 0, sd * (sp === "sheep" ? 0.25 : 0.4)]}
              />
              {sp === "cow" && <mesh geometry={gm.cone} material={M("#efe8d6")} position={[sd * 0.13, H[1] * 1.05, 0]} scale={[0.035, 0.14, 0.035]} rotation={[0, 0, -sd * 0.5]} />}
            </group>
          ))}
          {sp === "cow" && <mesh geometry={gm.sph8} material={M("#e8b4b0", 0.7)} position={[0, -0.07, H[2] * 1.05]} scale={[0.15, 0.115, 0.1]} />}
          {sp === "pig" && (
            <mesh material={M("#d98a85")} position={[0, -0.02, H[2] * 1.12]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.085, 0.09, 0.07, 10]} />
            </mesh>
          )}
          {(sp === "horse" || sp === "dog") && <mesh geometry={gm.sph8} material={M(sp === "horse" ? "#2a1d16" : "#2a1f18")} position={[0, -0.04, H[2] * 1.0]} scale={sp === "horse" ? [0.085, 0.1, 0.1] : [0.05, 0.045, 0.06]} />}
        </group>
      </group>
      {sp !== "sheep" && (
        <group ref={tail} position={[0, S.bodyY + S.br[1] * 0.4, -S.br[2] * 0.95]}>
          <mesh geometry={gm.cyl} material={M(sp === "horse" ? dark : col)} position={[0, -0.25, 0]} scale={sp === "dog" ? [0.025, 0.4, 0.025] : sp === "pig" ? [0.018, 0.2, 0.018] : sp === "horse" ? [0.06, 0.7, 0.06] : [0.02, 0.8, 0.02]} />
          {sp === "cow" && <mesh geometry={gm.sph8} material={M("#222")} position={[0, -0.72, 0]} scale={[0.06, 0.12, 0.06]} />}
        </group>
      )}
      <Talker lines={lines} y={S.bodyY + S.br[1] + 0.9} />
    </group>
  );
}

/* ---------- galinhas e patos ---------- */
function Chicken({ rect, shelter, variant }: { rect: [number, number, number, number]; shelter: [number, number]; variant: number }) {
  const g = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const head = useRef<THREE.Group>(null!);
  const legs = useRef<(THREE.Mesh | null)[]>([]);
  const gm = G();
  const step = useWander(g, { rect, speed: 0.55, stride: 16, shelter, shelterR: 1.5, graze: 0.6 });
  const col = ["#f3efe6", "#a8622f", "#3a2a22", "#d9c9a8"][variant % 4];
  useFrame((st, rawDt) => {
    const o = step(Math.min(rawDt, 0.1));
    const t = st.clock.elapsedTime;
    const mv = clamp(o.v / 0.55);
    legs.current.forEach((l, i) => l && (l.rotation.x = Math.sin(o.phase + i * Math.PI) * 0.8 * mv));
    const peck = o.graze > 0.5 ? Math.max(0, Math.sin(t * 7 + variant)) : 0;
    body.current.rotation.x = o.graze * 0.5 * (0.6 + peck * 0.5);
    head.current.position.z = 0.17 + Math.sin(o.phase * 2) * 0.03 * mv;
  });
  return (
    <group ref={g}>
      <group ref={body} position={[0, 0.3, 0]}>
        <mesh geometry={gm.sph} material={M(col, 0.95)} scale={[0.12, 0.15, 0.2]} castShadow />
        {[1, -1].map((sd) => (
          <mesh key={sd} geometry={gm.sph8} material={M(col, 0.95)} position={[sd * 0.115, 0.01, -0.01]} scale={[0.025, 0.1, 0.14]} />
        ))}
        {[0.7, 0, -0.7].map((r) => (
          <mesh key={r} geometry={gm.cone} material={M(variant % 2 ? "#2a1e18" : col)} position={[r * 0.04, 0.12, -0.22]} rotation={[-0.9, 0, r * 0.3]} scale={[0.04, 0.2, 0.025]} />
        ))}
        <group ref={head} position={[0, 0.17, 0.17]}>
          <mesh geometry={gm.sph8} material={M(col)} position={[0, 0.06, 0]} scale={0.06} />
          <mesh geometry={gm.box} material={M("#c8262a")} position={[0, 0.125, 0.01]} scale={[0.015, 0.04, 0.05]} />
          <mesh geometry={gm.cone} material={M("#e8a53a")} position={[0, 0.055, 0.075]} rotation={[Math.PI / 2, 0, 0]} scale={[0.02, 0.05, 0.02]} />
          <mesh geometry={gm.sph8} material={M("#c8262a")} position={[0, 0.02, 0.05]} scale={[0.012, 0.025, 0.012]} />
          {[1, -1].map((sd) => (
            <mesh key={sd} geometry={gm.sph8} material={M("#111")} position={[sd * 0.045, 0.08, 0.035]} scale={0.009} />
          ))}
        </group>
      </group>
      {[0.05, -0.05].map((x, i) => (
        <mesh key={x} ref={(el) => { legs.current[i] = el; }} geometry={gm.cyl} material={M("#d9a63a")} position={[x, 0.1, 0]} scale={[0.012, 0.2, 0.012]} />
      ))}
      {variant === 0 && <Talker lines={L.chicken} y={0.9} />}
    </group>
  );
}

function Duck({ variant }: { variant: number }) {
  const g = useRef<THREE.Group>(null!);
  const gm = G();
  const step = useWander(g, {
    rect: [0, 0, 0, 0],
    ellipse: { x: POND.x, z: POND.z, rx: POND.rx * 0.9, rz: POND.rz * 0.9 },
    speed: 0.35,
    stride: 3,
    graze: 0.2,
  });
  useFrame((st, rawDt) => {
    const o = step(Math.min(rawDt, 0.1));
    const t = st.clock.elapsedTime;
    g.current.position.y = -0.3 + Math.sin(t * 1.6 + variant) * 0.012;
    g.current.rotation.z = Math.sin(t * 1.3 + variant) * 0.03;
  });
  const hc = variant % 2 ? "#6a4a2a" : "#1f6b4a";
  return (
    <group ref={g} scale={1.1}>
      <mesh geometry={gm.sph} material={M(variant % 2 ? "#a88a62" : "#f4f1ea")} position={[0, 0.1, 0]} scale={[0.13, 0.1, 0.22]} castShadow />
      <mesh geometry={gm.cone} material={M("#f4f1ea")} position={[0, 0.15, -0.25]} rotation={[-1.2, 0, 0]} scale={[0.05, 0.12, 0.03]} />
      <mesh geometry={gm.sph8} material={M(hc)} position={[0, 0.27, 0.17]} scale={0.065} />
      <mesh geometry={gm.cyl} material={M(hc)} position={[0, 0.2, 0.15]} rotation={[0.3, 0, 0]} scale={[0.04, 0.14, 0.04]} />
      <mesh geometry={gm.box} material={M("#e8b53a")} position={[0, 0.265, 0.25]} scale={[0.06, 0.02, 0.08]} />
      {[1, -1].map((sd) => (
        <mesh key={sd} geometry={gm.sph8} material={M("#111")} position={[sd * 0.04, 0.29, 0.2]} scale={0.01} />
      ))}
      {variant === 0 && <Talker lines={L.duck} y={0.7} />}
    </group>
  );
}

/* ============================================================
   TRATOR + CARRETA (percorre as estradas de terra)
   ============================================================ */
function Wheel({ r, w, x, y, z, refCb }: { r: number; w: number; x: number; y: number; z: number; refCb: (el: THREE.Group | null) => void }) {
  return (
    <group position={[x, y, z]}>
      <group ref={refCb}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={M("#1b1b1d", 0.95)}>
          <cylinderGeometry args={[r, r, w, 22]} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} material={M("#d6ae3a", 0.5)}>
          <cylinderGeometry args={[r * 0.58, r * 0.58, w + 0.03, 14]} />
        </mesh>
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={i} position={[0, Math.cos((i / 10) * 6.283) * r, Math.sin((i / 10) * 6.283) * r]} rotation={[(i / 10) * 6.283, 0, 0]} material={M("#111112", 1)}>
            <boxGeometry args={[w * 1.02, 0.07, 0.12]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Tractor() {
  const m = getMats();
  const tr = useRef<THREE.Group>(null!);
  const tl = useRef<THREE.Group>(null!);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  const twheels = useRef<(THREE.Group | null)[]>([]);
  const beacon = useRef<THREE.Mesh>(null!);
  const spot = useRef<THREE.SpotLight>(null!);
  const tgt = useRef<THREE.Object3D>(null!);
  const puffs = useRef<(THREE.Sprite | null)[]>([]);
  const u = useRef(0.02);
  const len = useMemo(() => loopCurve.getLength(), []);
  const ctl = useRef<PState>({ act: "sit", phase: 0, umbrella: false });
  const smoke = useMemo(() => radialTexture("rgba(60,60,60,0.8)", "rgba(60,60,60,0)"), []);
  const bales = useMemo(() => {
    const P: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 2; j++) {
        const gg = new THREE.BoxGeometry(0.85, 0.46, 0.46);
        paint(gg, (px) => new THREE.Color().setRGB(0.82, 0.68, 0.3).multiplyScalar(0.9 + 0.1 * Math.sin(px * 32)));
        place(gg, [(i - 1) * 0.9, 1.1, (j - 0.5) * 0.7], [0, Math.PI / 2 * 0 + (i + j) * 0.03, 0]);
        P.push(gg);
      }
    for (let i = 0; i < 2; i++) {
      const gg = new THREE.BoxGeometry(0.85, 0.46, 0.46);
      paint(gg, (px) => new THREE.Color().setRGB(0.8, 0.66, 0.28).multiplyScalar(0.9 + 0.1 * Math.sin(px * 32)));
      place(gg, [(i - 0.5) * 0.9, 1.56, 0]);
      P.push(gg);
    }
    return merge(P);
  }, []);
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), t: new THREE.Vector3() }), []);

  useLayoutEffect(() => {
    if (spot.current && tgt.current) spot.current.target = tgt.current;
  }, []);

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const s = fx.s;
    const speed = 2.8 * (1 - 0.3 * s.rain) * (1 - 0.3 * s.fog);
    u.current = (u.current + (speed * dt) / len) % 1;
    const place1 = (grp: THREE.Group, uu: number) => {
      const uk = ((uu % 1) + 1) % 1;
      loopCurve.getPointAt(uk, tmp.p);
      loopCurve.getTangentAt(uk, tmp.t);
      grp.position.set(tmp.p.x, 0.0, tmp.p.z);
      grp.rotation.y = Math.atan2(tmp.t.x, tmp.t.z);
    };
    place1(tr.current, u.current);
    place1(tl.current, u.current - 4.6 / len);
    const spin = (u.current * len) / 0.85;
    wheels.current.forEach((w, i) => w && (w.rotation.x = spin * (i < 2 ? 1 : 1.7)));
    twheels.current.forEach((w) => w && (w.rotation.x = (u.current * len) / 0.55));
    ctl.current.phase = 0;
    const gl = clamp(Math.max(s.night, s.dark * 0.7, s.fog * 0.6));
    spot.current.intensity = gl * 70;
    m.bulb.emissiveIntensity = Math.max(m.bulb.emissiveIntensity, gl * 3);
    (beacon.current.material as THREE.MeshStandardMaterial).emissiveIntensity = (Math.sin(st.clock.elapsedTime * 7) > 0 ? 2.5 : 0.1) * (0.3 + gl);
    const t = st.clock.elapsedTime;
    puffs.current.forEach((sp, i) => {
      if (!sp) return;
      const k = (t * 0.9 + i / 5) % 1;
      sp.position.set(0.35 + Math.cos(s.windDir) * k * 0.4, 2.2 + k * 1.3, 1.45 + Math.sin(s.windDir) * k * 0.4);
      sp.scale.setScalar(0.15 + k * 0.5);
      (sp.material as THREE.SpriteMaterial).opacity = Math.sin(k * Math.PI) * 0.35;
    });
  });

  return (
    <>
      <group ref={tr}>
        {/* motor / capô */}
        <mesh position={[0, 1.0, 1.05]} castShadow material={M("#b32d22", 0.55)}>
          <boxGeometry args={[0.85, 0.65, 1.2]} />
        </mesh>
        <mesh position={[0, 1.36, 1.05]} material={M("#8f2118", 0.55)}>
          <boxGeometry args={[0.6, 0.05, 1.0]} />
        </mesh>
        <mesh position={[0, 0.85, 0.15]} castShadow material={M("#a42a20", 0.6)}>
          <boxGeometry args={[0.95, 0.6, 1.1]} />
        </mesh>
        <mesh position={[0, 1.0, 1.66]} material={M("#2a2a2c", 0.6)}>
          <boxGeometry args={[0.7, 0.5, 0.06]} />
        </mesh>
        {[0.3, -0.3].map((x) => (
          <mesh key={x} position={[x, 1.2, 1.7]} material={m.bulb}>
            <sphereGeometry args={[0.09, 8, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 0.55, 1.4]} castShadow material={M("#2a2a2c", 0.8)}>
          <boxGeometry args={[0.35, 0.3, 0.5]} />
        </mesh>
        <mesh position={[0.3, 1.9, 1.45]} material={M("#2b2b2d", 0.6)}>
          <cylinderGeometry args={[0.04, 0.045, 1.0, 8]} />
        </mesh>
        {/* cabine */}
        {[[0.5, 0.1], [-0.5, 0.1], [0.5, -1.1], [-0.5, -1.1]].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 2.0, z]} material={M("#2a2a2c", 0.7)}>
            <boxGeometry args={[0.06, 1.55, 0.06]} />
          </mesh>
        ))}
        <mesh position={[0, 2.0, -0.5]} material={new THREE.MeshStandardMaterial({ color: "#a8cfe0", transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.3 })}>
          <boxGeometry args={[0.98, 1.4, 1.18]} />
        </mesh>
        <mesh position={[0, 2.8, -0.5]} castShadow material={M("#3a3d42", 0.7)}>
          <boxGeometry args={[1.25, 0.08, 1.5]} />
        </mesh>
        <mesh position={[0, 1.2, -0.5]} material={M("#2a2a2c", 0.9)}>
          <boxGeometry args={[1.0, 0.08, 1.2]} />
        </mesh>
        <mesh ref={beacon} position={[0, 2.92, -0.95]} material={new THREE.MeshStandardMaterial({ color: "#ff9d1c", emissive: "#ff9d1c", emissiveIntensity: 0 })}>
          <sphereGeometry args={[0.1, 8, 6]} />
        </mesh>
        <mesh position={[0, 1.38, -0.85]} material={M("#202226", 0.9)}>
          <boxGeometry args={[0.45, 0.1, 0.4]} />
        </mesh>
        <mesh position={[0, 1.72, -0.98]} material={M("#202226", 0.9)}>
          <boxGeometry args={[0.45, 0.6, 0.08]} />
        </mesh>
        <mesh position={[0, 1.65, -0.2]} rotation={[-0.9, 0, 0]} material={M("#111", 0.7)}>
          <torusGeometry args={[0.15, 0.025, 6, 16]} />
        </mesh>
        {/* paralamas */}
        {[1, -1].map((sd) => (
          <mesh key={sd} position={[sd * 1.02, 1.82, -0.65]} castShadow material={M("#b32d22", 0.55)}>
            <boxGeometry args={[0.55, 0.07, 1.7]} />
          </mesh>
        ))}
        {/* rodas */}
        <Wheel r={0.85} w={0.5} x={1.0} y={0.85} z={-0.65} refCb={(el) => { wheels.current[0] = el; }} />
        <Wheel r={0.85} w={0.5} x={-1.0} y={0.85} z={-0.65} refCb={(el) => { wheels.current[1] = el; }} />
        <Wheel r={0.5} w={0.3} x={0.75} y={0.5} z={1.25} refCb={(el) => { wheels.current[2] = el; }} />
        <Wheel r={0.5} w={0.3} x={-0.75} y={0.5} z={1.25} refCb={(el) => { wheels.current[3] = el; }} />
        <mesh position={[0, 0.85, -0.65]} material={M("#2a2a2c")}>
          <boxGeometry args={[2, 0.12, 0.12]} />
        </mesh>
        {/* motorista */}
        <group position={[0, 0.56, -0.78]} scale={1}>
          <Person look={LOOKS.driver} ctl={ctl} lines={L.driver} scale={0.88} />
        </group>
        <spotLight ref={spot} position={[0, 1.3, 1.7]} angle={0.6} penumbra={0.8} distance={32} decay={1.6} intensity={0} color="#ffe6b0" />
        <object3D ref={tgt} position={[0, 0, 14]} />
        {Array.from({ length: 5 }, (_, i) => (
          <sprite key={i} ref={(el) => { puffs.current[i] = el; }}>
            <spriteMaterial map={smoke} transparent depthWrite={false} />
          </sprite>
        ))}
        <Talker lines={L.tractor} y={3.4} />
      </group>
      {/* carreta com fardos */}
      <group ref={tl}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow material={M("#6b4a2c", 0.9)}>
          <boxGeometry args={[2.1, 0.14, 1.7]} />
        </mesh>
        {[0.88, -0.88].map((z) => (
          <mesh key={z} position={[0, 0.95, z]} material={M("#7a5636", 0.9)}>
            <boxGeometry args={[2.1, 0.3, 0.06]} />
          </mesh>
        ))}
        <mesh position={[0, 0.62, 1.4]} material={M("#2a2a2c")}>
          <boxGeometry args={[0.12, 0.12, 1.4]} />
        </mesh>
        <Wheel r={0.52} w={0.28} x={0.95} y={0.52} z={-0.1} refCb={(el) => { twheels.current[0] = el; }} />
        <Wheel r={0.52} w={0.28} x={-0.95} y={0.52} z={-0.1} refCb={(el) => { twheels.current[1] = el; }} />
        <mesh geometry={bales} material={m.hay} position={[0, -0.1, 0]} castShadow />
      </group>
    </>
  );
}

/* ============================================================
   VIDA AÉREA: pássaros, borboletas, vaga-lumes
   ============================================================ */
function Flock() {
  const birds = useRef<(THREE.Group | null)[]>([]);
  const wings = useRef<{ l: THREE.Mesh | null; r: THREE.Mesh | null }[]>([]);
  const grp = useRef<THREE.Group>(null!);
  const cfg = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        cx: (rnd() - 0.5) * 80, cz: -10 + rnd() * 30, r: 30 + rnd() * 40, h: 22 + rnd() * 22,
        w: (0.07 + rnd() * 0.06) * (i % 2 ? 1 : -1), ph: rnd() * 6.28, fl: 5 + rnd() * 3,
      })),
    [],
  );
  useFrame((st) => {
    const s = fx.s;
    const vis = s.day > 0.35 && s.rain < 0.15 && s.fog < 0.6 && s.storm < 0.1 && s.snow < 0.2;
    grp.current.visible = vis;
    if (!vis) return;
    const t = st.clock.elapsedTime;
    cfg.forEach((c, i) => {
      const b = birds.current[i];
      if (!b) return;
      const a = t * c.w + c.ph;
      b.position.set(c.cx + Math.cos(a) * c.r, c.h + Math.sin(a * 2.1) * 3, c.cz + Math.sin(a) * c.r);
      const vx = -Math.sin(a) * c.r * c.w;
      const vz = Math.cos(a) * c.r * c.w;
      b.rotation.y = Math.atan2(vx, vz);
      const glide = Math.sin(t * 0.3 + i) > 0.6 ? 0.15 : 1;
      const f = Math.sin(t * c.fl + i) * 0.7 * glide;
      const w = wings.current[i];
      if (w?.l) w.l.rotation.z = f + 0.1;
      if (w?.r) w.r.rotation.z = -f - 0.1;
      b.rotation.z = Math.sin(a) * 0.15;
    });
  });
  return (
    <group ref={grp}>
      {cfg.map((_, i) => (
        <group key={i} ref={(el) => { birds.current[i] = el; }} scale={2.1}>
          <mesh material={M("#1c1c20")}>
            <sphereGeometry args={[0.1, 6, 5]} />
          </mesh>
          <mesh position={[0, 0, 0.12]} material={M("#1c1c20")}>
            <sphereGeometry args={[0.06, 6, 5]} />
          </mesh>
          <mesh position={[0, 0, -0.16]} rotation={[Math.PI / 2, 0, 0]} material={M("#1c1c20")}>
            <coneGeometry args={[0.05, 0.2, 4]} />
          </mesh>
          <group ref={(el) => { (wings.current[i] ??= { l: null, r: null }); wings.current[i].l = el as any; }} />
          {[1, -1].map((sd) => (
            <group key={sd} position={[0, 0.02, 0]} ref={(el) => { (wings.current[i] ??= { l: null, r: null }); if (sd > 0) wings.current[i].l = el as any; else wings.current[i].r = el as any; }}>
              <mesh position={[sd * 0.2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} material={new THREE.MeshStandardMaterial({ color: "#26262b", side: THREE.DoubleSide })}>
                <planeGeometry args={[0.4, 0.2]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

function Butterflies() {
  const grp = useRef<THREE.Group>(null!);
  const items = useRef<{ g: THREE.Group | null; l: THREE.Group | null; r: THREE.Group | null }[]>([]);
  const cols = ["#ff8fc8", "#ffd166", "#9ad7ff", "#ffffff", "#ff9f43"];
  useFrame((st) => {
    const s = fx.s;
    const vis = s.day > 0.6 && s.rain < 0.1 && s.temp > 14 && s.wind < 0.6 && s.snow < 0.1 && s.fog < 0.6;
    grp.current.visible = vis;
    if (!vis) return;
    items.current.forEach((it, i) => {
      if (!it.g) return;
      const t = st.clock.elapsedTime + i * 17;
      it.g.position.set(Math.sin(t * 0.21 + i) * 36 + (i % 2 ? 10 : -10), 1.4 + Math.sin(t * 0.9) * 0.6 + (i % 3) * 0.3, Math.sin(t * 0.33 + 1 + i) * 14 + 4);
      it.g.rotation.y = Math.atan2(Math.cos(t * 0.21 + i) * 0.21, Math.cos(t * 0.33 + 1 + i) * 0.33);
      const f = Math.sin(t * 14);
      if (it.l) it.l.rotation.z = 0.25 + f * 0.6;
      if (it.r) it.r.rotation.z = -(0.25 + f * 0.6);
    });
  });
  return (
    <group ref={grp}>
      {cols.concat(cols).map((c, i) => (
        <group key={i} ref={(el) => { (items.current[i] ??= { g: null, l: null, r: null }).g = el; }} scale={1.3}>
          <mesh material={M("#2a2a2a")}>
            <boxGeometry args={[0.05, 0.05, 0.2]} />
          </mesh>
          {[1, -1].map((sd) => (
            <group key={sd} ref={(el) => { (items.current[i] ??= { g: null, l: null, r: null })[sd > 0 ? "l" : "r"] = el; }}>
              <mesh position={[sd * 0.14, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} material={new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })}>
                <planeGeometry args={[0.28, 0.2]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

const FF_VERT = /* glsl */ `
uniform float uTime; uniform float uScale; uniform float uA;
attribute float aR;
varying float vA;
void main(){
  vec3 p = position;
  p.x += sin(uTime*0.4 + aR*30.0)*1.6; p.z += cos(uTime*0.35 + aR*50.0)*1.6; p.y += sin(uTime*0.6 + aR*20.0)*0.5;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(18.0, 0.22 * uScale / max(0.1, -mv.z));
  vA = uA * pow(0.5 + 0.5*sin(uTime*(1.2+aR*2.0) + aR*40.0), 3.0);
}`;
const FF_FRAG = /* glsl */ `
varying float vA;
void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(0.85,1.0,0.45,a*vA); }`;

function Fireflies() {
  const ref = useRef<THREE.Points>(null!);
  const { geo, mat } = useMemo(() => {
    const N = 120;
    const p = new Float32Array(N * 3);
    const r = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      p.set([(rnd() - 0.5) * 100, 0.4 + rnd() * 2.4, -24 + rnd() * 70], i * 3);
      r[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aR", new THREE.BufferAttribute(r, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: FF_VERT, fragmentShader: FF_FRAG,
      uniforms: { uTime: { value: 0 }, uScale: { value: 800 }, uA: { value: 0 } },
    });
    return { geo: g, mat: m };
  }, []);
  useFrame((st) => {
    const s = fx.s;
    const a = clamp((s.night - 0.5) * 2) * (1 - s.rain * 2) * (s.temp > 10 ? 1 : 0) * (1 - s.snow);
    ref.current.visible = a > 0.02;
    if (a <= 0.02) return;
    mat.uniforms.uTime.value = st.clock.elapsedTime;
    mat.uniforms.uA.value = a;
    const cam = st.camera as THREE.PerspectiveCamera;
    mat.uniforms.uScale.value = (st.size.height * st.viewport.dpr) / (2 * Math.tan((cam.fov * Math.PI) / 360));
  });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />;
}

/* ============================================================
   TUDO JUNTO
   ============================================================ */
const PASTURE_RECT: [number, number, number, number] = [PASTURE.x0 + 2, PASTURE.x1 - 2, PASTURE.z0 + 2, PASTURE.z1 - 2];
const PS: [number, number] = [SHELTER.x, SHELTER.z];
const DOOR: [number, number] = [HOUSE.x, HOUSE.z + 5.9];

export function Creatures() {
  useEffect(() => {
    getMats();
  }, []);
  return (
    <group>
      <Tractor />

      {/* Pessoas */}
      <Farmer
        look={LOOKS.man} tool="hoe" lines={L.farmer} home={[-22, 19.2]}
        door={DOOR}
        spots={() => [-44 + rnd() * 36, 19.4]}
        work={{ pick: () => [-44 + rnd() * 36, 17.2], yaw: Math.PI, chance: 0.55 }}
        route={(x) => [[x, 19.5], [0, 19.5], [0, -31.5]]}
      />
      <Farmer
        look={LOOKS.woman} tool="can" lines={L.woman} home={[3, -28]} speed={1.0}
        door={DOOR}
        spots={() => [-6 + rnd() * 12, -28 + rnd() * 48]}
        work={{ pick: () => [rnd() > 0.5 ? 6.6 : -6.6, -22 + rnd() * 36], yaw: rnd() > 0.5 ? Math.PI / 2 : -Math.PI / 2, chance: 0.5 }}
        route={() => [[0, -30]]}
      />
      <Farmer
        look={LOOKS.rancher} lines={L.farmer} home={[24, 42]} speed={1.0}
        door={DOOR}
        spots={() => [PASTURE.x0 + 3 + rnd() * 36, PASTURE.z0 + 3 + rnd() * 20]}
        route={() => [[8, 28], [0, 24], [0, -31.5]]}
      />

      {/* Pasto */}
      {[0, 1, 2].map((i) => <Quadruped key={`c${i}`} sp="cow" rect={PASTURE_RECT} shelter={PS} lines={L.cow} scale={0.95 + i * 0.05} />)}
      {[0, 1, 2, 3, 4].map((i) => <Quadruped key={`s${i}`} sp="sheep" rect={PASTURE_RECT} shelter={PS} lines={i === 0 ? L.sheep : {}} scale={0.9 + (i % 3) * 0.1} />)}
      {[0, 1].map((i) => <Quadruped key={`h${i}`} sp="horse" rect={PASTURE_RECT} shelter={PS} lines={i === 0 ? L.horse : {}} variant={i * 2} />)}
      {[0, 1].map((i) => <Quadruped key={`p${i}`} sp="pig" rect={[PASTURE.x0 + 2, PASTURE.x0 + 14, PASTURE.z1 - 10, PASTURE.z1 - 2]} shelter={PS} lines={i === 0 ? L.pig : {}} variant={i} />)}
      <Quadruped sp="dog" rect={[-6, 6, -30, 20]} shelter={[HOUSE.x + 2, HOUSE.z + 6.5]} lines={L.dog} />

      {/* Galinheiro e lago */}
      {[0, 1, 2, 3, 4, 5].map((i) => <Chicken key={i} rect={[COOP.x - 7, COOP.x + 7, COOP.z + 2, COOP.z + 8]} shelter={[COOP.x, COOP.z + 2.2]} variant={i} />)}
      {[0, 1, 2, 3].map((i) => <Duck key={i} variant={i} />)}

      <Flock />
      <Butterflies />
      <Fireflies />
    </group>
  );
}
