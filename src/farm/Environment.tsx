import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { WeatherState } from "../weather";
import { env, windU, terrainU, windowMat, smoothstep, clamp, mulberry32, type Cat } from "./shared";

/* ============================================================
   AMBIENTE — céu, luzes, névoa, nuvens, chuva, neve, relâmpagos.
   Tudo é dirigido pelo WeatherState (Open-Meteo) e interpolado
   suavemente, então mudanças de clima acontecem sem "pulos".
   ============================================================ */

const C = (hex: string) => new THREE.Color(hex);
const DAY_TOP = C("#2f78cf");
const DAY_HOR = C("#a9d0ee");
const WARM_TOP = C("#4d6ea8");
const WARM_HOR = C("#ff9c5a");
const NIGHT_TOP = C("#040a1a");
const NIGHT_HOR = C("#0e1a34");
const GREY_TOP = C("#8d99a4");
const GREY_HOR = C("#c5cdd3");
const STORM_TOP = C("#39414a");
const STORM_HOR = C("#5f676f");
const FOG_GREY = C("#c9d0d4");
const SNOW_GREY = C("#d3dae0");
const SUN_WHITE = C("#fff2dc");
const SUN_WARM = C("#ff9a58");
const MOON_COL = C("#a9c2ff");
const WHITE = C("#ffffff");
const GND_DAY = C("#4a7a3a");
const GND_NIGHT = C("#0b140e");
const AMB_DAY = C("#eaf2ff");
const AMB_NIGHT = C("#7487c8");
const CL_DAY = C("#ffffff");
const CL_WARM = C("#ffb98f");
const CL_NIGHT = C("#252d46");
const CL_GREY = C("#aab2b9");
const CL_STORM = C("#4b535b");

const CLOUD_COL = new THREE.Color("#ffffff");

const skyVert = /* glsl */ `
varying vec3 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const skyFrag = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uSunCol;
uniform float uSunVis; uniform float uMoonVis; uniform float uStars; uniform float uTime; uniform float uWarm; uniform float uFlash;
varying vec3 vWorld;
float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  vec3 d = normalize(vWorld - cameraPosition);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHor, uTop, pow(h, 0.5));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(sd, 5.0) * 0.22 + pow(sd, 60.0) * 0.5) * uSunVis * (0.45 + uWarm);
  col = mix(col, uSunCol * 1.8, smoothstep(0.9988, 0.9994, sd) * uSunVis);
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.45, 0.55, 0.85) * pow(md, 30.0) * 0.25 * uMoonVis;
  col = mix(col, vec3(0.93, 0.95, 1.0), smoothstep(0.9993, 0.9997, md) * uMoonVis);
  float s = hash3(floor(d * 240.0));
  float star = step(0.9968, s) * (0.55 + 0.45 * sin(uTime * 2.0 + s * 60.0)) * smoothstep(0.02, 0.25, d.y);
  col += vec3(star) * uStars;
  col += vec3(uFlash * 0.45);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

interface Cur {
  init: boolean;
  top: THREE.Color; hor: THREE.Color; fog: THREE.Color; sunCol: THREE.Color;
  hemiSky: THREE.Color; hemiGnd: THREE.Color; ambCol: THREE.Color; cloudCol: THREE.Color;
  lightDir: THREE.Vector3; sunDisp: THREE.Vector3; moonDisp: THREE.Vector3;
  sunI: number; hemiI: number; ambI: number; fogNear: number; fogFar: number;
  wet: number; storm: number; snow: number; fogK: number; wind: number;
  daylight: number; cloud: number; sunVis: number; moonVis: number; stars: number; warm: number; ovc: number;
}
const NUM_KEYS: (keyof Cur)[] = [
  "sunI", "hemiI", "ambI", "fogNear", "fogFar", "wet", "storm", "snow", "fogK", "wind",
  "daylight", "cloud", "sunVis", "moonVis", "stars", "warm", "ovc",
];
const COL_KEYS = ["top", "hor", "fog", "sunCol", "hemiSky", "hemiGnd", "ambCol", "cloudCol"] as const;
const VEC_KEYS = ["lightDir", "sunDisp", "moonDisp"] as const;

const mkState = (): Cur => ({
  init: false,
  top: new THREE.Color(), hor: new THREE.Color(), fog: new THREE.Color(), sunCol: new THREE.Color(),
  hemiSky: new THREE.Color(), hemiGnd: new THREE.Color(), ambCol: new THREE.Color(), cloudCol: new THREE.Color(),
  lightDir: new THREE.Vector3(0, 1, 0), sunDisp: new THREE.Vector3(0, 0.1, -1), moonDisp: new THREE.Vector3(0, 0.1, -1),
  sunI: 1, hemiI: 0.5, ambI: 0.2, fogNear: 100, fogFar: 600,
  wet: 0, storm: 0, snow: 0, fogK: 0, wind: 0.2, daylight: 1, cloud: 0.2, sunVis: 1, moonVis: 0, stars: 0, warm: 0, ovc: 0,
});

const tg = mkState();
const tmpA = new THREE.Color();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

function computeTarget(w: WeatherState) {
  const d = w.daylight;
  const rainy = w.condition === "rain" || w.condition === "drizzle" || w.condition === "storm";
  const storm = w.condition === "storm" ? 1 : 0;
  const wet = rainy ? Math.max(0.2, w.precip) : 0;
  const snow = w.condition === "snow" ? Math.max(0.3, w.precip) : 0;
  const fogK = w.condition === "fog" ? 1 : 0;
  const ovc = smoothstep(0.35, 0.95, w.cloud);
  const sunY = Math.sin(Math.PI * w.sunF);
  const warm = (1 - smoothstep(0, 0.3, sunY)) * smoothstep(0, 0.35, d);
  const lumi = 0.12 + 0.88 * d;

  // --- céu
  tg.top.copy(NIGHT_TOP).lerp(DAY_TOP, d).lerp(WARM_TOP, warm * 0.85);
  tg.hor.copy(NIGHT_HOR).lerp(DAY_HOR, d).lerp(WARM_HOR, warm * 0.9);
  tmpA.copy(GREY_TOP).lerp(STORM_TOP, storm).multiplyScalar(lumi);
  tg.top.lerp(tmpA, ovc);
  tmpA.copy(GREY_HOR).lerp(STORM_HOR, storm).multiplyScalar(lumi).lerp(WARM_HOR, warm * 0.22);
  tg.hor.lerp(tmpA, ovc);
  tmpA.copy(FOG_GREY).multiplyScalar(0.1 + 0.9 * d);
  tg.top.lerp(tmpA, fogK * 0.8);
  tg.hor.lerp(tmpA, fogK * 0.95);
  tmpA.copy(SNOW_GREY).multiplyScalar(lumi);
  tg.hor.lerp(tmpA, snow * 0.6);
  tg.top.lerp(tmpA, snow * 0.4);
  tg.fog.copy(tg.hor);

  tg.fogNear = 100 + (6 - 100) * fogK;
  let far = 620 + (85 - 620) * fogK;
  far *= 1 - 0.5 * wet - 0.45 * snow;
  tg.fogFar = far;
  tg.fogNear = Math.min(tg.fogNear, far * 0.5);

  // --- luz
  const sunI = 2.5 * d * (0.3 + 0.7 * smoothstep(0, 0.45, sunY)) * (1 - ovc * 0.72) * (1 - storm * 0.2) * (1 - fogK * 0.4);
  const moonI = 0.55 * (1 - d) * (1 - ovc * 0.7);
  tg.sunI = sunI + moonI;
  tmpV.set(Math.cos(Math.PI * w.sunF), 0.22 + 0.78 * sunY, -0.35).normalize().multiplyScalar(sunI + 0.0001);
  tmpV2.set(Math.cos(Math.PI * w.moonF), 0.3 + 0.7 * Math.sin(Math.PI * w.moonF), -0.3).normalize().multiplyScalar(moonI + 0.0001);
  tg.lightDir.copy(tmpV).add(tmpV2).normalize();
  tg.sunCol.copy(SUN_WHITE).lerp(SUN_WARM, warm).lerp(MOON_COL, moonI / (sunI + moonI + 0.0001));
  tg.hemiI = 0.3 + 0.42 * d + ovc * 0.25 * d - storm * 0.08;
  tg.hemiSky.copy(tg.top).lerp(WHITE, 0.35);
  tg.hemiGnd.copy(GND_NIGHT).lerp(GND_DAY, d).lerp(SNOW_GREY, snow * 0.6);
  tg.ambI = 0.2 + 0.12 * d;
  tg.ambCol.copy(AMB_NIGHT).lerp(AMB_DAY, d);

  // --- discos
  tg.sunDisp.set(Math.cos(Math.PI * w.sunF) * 0.85, 0.04 + 0.16 * sunY, -1).normalize();
  tg.moonDisp.set(Math.cos(Math.PI * w.moonF) * 0.85, 0.07 + 0.2 * Math.sin(Math.PI * w.moonF), -1).normalize();
  tg.sunVis = smoothstep(0.05, 0.4, d) * (1 - ovc * 0.95) * (1 - fogK);
  tg.moonVis = (1 - smoothstep(0.2, 0.7, d)) * (1 - ovc * 0.95) * (1 - fogK);
  tg.stars = (1 - smoothstep(0.1, 0.6, d)) * (1 - ovc) * (1 - fogK);
  tg.warm = warm;

  // --- nuvens
  tg.cloudCol.copy(CL_NIGHT).lerp(CL_DAY, smoothstep(0, 0.7, d)).lerp(CL_WARM, warm * 0.7);
  tmpA.copy(CL_GREY).lerp(CL_STORM, storm).multiplyScalar(0.2 + 0.8 * d);
  tg.cloudCol.lerp(tmpA, ovc);

  tg.wet = wet;
  tg.storm = storm;
  tg.snow = snow;
  tg.fogK = fogK;
  tg.wind = w.wind + storm * 0.2;
  tg.daylight = d;
  tg.cloud = w.cloud;
  tg.ovc = ovc;
}

function categoryOf(w: WeatherState): Cat {
  if (w.condition === "storm") return "storm";
  if (w.condition === "rain" || w.condition === "drizzle") return "rain";
  if (w.condition === "snow") return "snow";
  if (w.condition === "fog") return "fog";
  if (w.daylight < 0.3) return "night";
  if (w.temperature >= 32) return "hot";
  return "calm";
}

/* ============================================================
   Environment (componente principal)
   ============================================================ */
export function Environment({ wx, low }: { wx: WeatherState; low: boolean }) {
  const wxRef = useRef(wx);
  wxRef.current = wx;
  const lowRef = useRef(low);
  lowRef.current = low;
  const { scene } = useThree();

  const sunL = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const amb = useRef<THREE.AmbientLight>(null!);
  const bolt = useRef<THREE.Group>(null!);
  const [boltSeed, setBoltSeed] = useState(1);

  const fog = useMemo(() => new THREE.Fog("#a9d0ee", 100, 600), []);
  useLayoutEffect(() => {
    scene.fog = fog;
    scene.background = null;
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  const sky = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color() },
          uHor: { value: new THREE.Color() },
          uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
          uMoonDir: { value: new THREE.Vector3(0, 0.1, -1) },
          uSunCol: { value: new THREE.Color() },
          uSunVis: { value: 1 },
          uMoonVis: { value: 0 },
          uStars: { value: 0 },
          uTime: { value: 0 },
          uWarm: { value: 0 },
          uFlash: { value: 0 },
        },
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    []
  );

  const cur = useRef<Cur>(mkState());
  const L = useRef({ next: 5, flash: 0, second: -1 });

  useEffect(() => {
    windU.uGrow.value = 0;
  }, []);

  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const t = st.clock.elapsedTime;
    const w = wxRef.current;
    const S = cur.current;
    computeTarget(w);

    if (!S.init) {
      S.init = true;
      const SR = S as unknown as Record<string, number>;
      for (const k of NUM_KEYS) SR[k] = tg[k] as number;
      for (const k of COL_KEYS) S[k].copy(tg[k]);
      for (const k of VEC_KEYS) S[k].copy(tg[k]);
    } else {
      const k = 1 - Math.exp(-dt * 1.1);
      const SR = S as unknown as Record<string, number>;
      for (const key of NUM_KEYS) {
        const a = SR[key];
        SR[key] = a + ((tg[key] as number) - a) * k;
      }
      for (const key of COL_KEYS) S[key].lerp(tg[key], k);
      for (const key of VEC_KEYS) S[key].lerp(tg[key], k).normalize();
    }

    // grow-in da lavoura
    windU.uGrow.value = clamp((t - 0.4) / 4.5);
    windU.uTime.value = t;
    windU.uWind.value = 0.1 + S.wind * 0.85;

    // --- relâmpagos
    const l = L.current;
    if (S.storm > 0.6 && t > l.next) {
      l.flash = 1;
      l.second = t + 0.13 + Math.random() * 0.1;
      l.next = t + 4 + Math.random() * 9;
      setBoltSeed(Math.random() * 1000);
    }
    if (l.second > 0 && t > l.second) {
      l.flash = Math.max(l.flash, 0.85);
      l.second = -1;
    }
    l.flash = Math.max(0, l.flash - dt * 4.5);
    if (bolt.current) bolt.current.visible = l.flash > 0.2;

    // --- publica no env global
    env.daylight = S.daylight;
    env.dark = 1 - S.daylight;
    env.wet = S.wet;
    env.storm = S.storm;
    env.snow = S.snow;
    env.fog = S.fogK;
    env.wind = S.wind;
    env.cloud = S.cloud;
    env.flash = l.flash;
    env.cat = categoryOf(w);
    env.quality = lowRef.current ? 0.45 : 1;
    terrainU.uSnow.value = S.snow;
    terrainU.uWet.value = S.wet;
    windowMat.emissiveIntensity = smoothstep(0.25, 0.8, 1 - S.daylight + S.storm * 0.5 + S.wet * 0.15) * 1.8;
    CLOUD_COL.copy(S.cloudCol).lerp(WHITE, l.flash * 0.6);

    // --- aplica
    const u = sky.uniforms;
    u.uTop.value.copy(S.top);
    u.uHor.value.copy(S.hor);
    u.uSunDir.value.copy(S.sunDisp);
    u.uMoonDir.value.copy(S.moonDisp);
    u.uSunCol.value.copy(S.sunCol);
    u.uSunVis.value = S.sunVis;
    u.uMoonVis.value = S.moonVis;
    u.uStars.value = S.stars;
    u.uTime.value = t;
    u.uWarm.value = S.warm;
    u.uFlash.value = l.flash;

    fog.color.copy(S.fog);
    fog.near = S.fogNear;
    fog.far = S.fogFar;

    if (sunL.current) {
      sunL.current.intensity = S.sunI + l.flash * 0.6;
      sunL.current.color.copy(S.sunCol);
      sunL.current.position.copy(S.lightDir).multiplyScalar(110);
    }
    if (hemi.current) {
      hemi.current.intensity = S.hemiI + l.flash * 2.4;
      hemi.current.color.copy(S.hemiSky);
      hemi.current.groundColor.copy(S.hemiGnd);
    }
    if (amb.current) {
      amb.current.intensity = S.ambI + l.flash * 0.8;
      amb.current.color.copy(S.ambCol);
    }
  });

  return (
    <>
      <mesh material={sky} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[1100, 24, 16]} />
      </mesh>
      <ambientLight ref={amb} intensity={0.3} />
      <hemisphereLight ref={hemi} args={["#cfe8ff", "#3c6e31", 0.5]} />
      <directionalLight
        ref={sunL}
        position={[40, 70, -30]}
        intensity={2}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-78}
        shadow-camera-right={78}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={5}
        shadow-camera-far={330}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
      <Clouds />
      <Rain />
      <Snow />
      <group ref={bolt} visible={false}>
        <Bolt seed={boltSeed} />
      </group>
    </>
  );
}

/* ============================================================
   NUVENS — 1 InstancedMesh; quantidade e cor seguem o clima
   ============================================================ */
const N_CLOUDS = 30;
const PUFFS = 6;

function Clouds() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    const r = mulberry32(11);
    return Array.from({ length: N_CLOUDS }, (_, i) => ({
      x: (r() - 0.5) * 840,
      y: 30 + r() * 26,
      z: -330 + r() * 270,
      s: 0.8 + r() * 0.9,
      thr: (i + r()) / N_CLOUDS,
      vis: 0,
      puffs: Array.from({ length: PUFFS }, () => ({
        ox: (r() - 0.5) * 2.6,
        oy: (r() - 0.3) * 0.5,
        oz: (r() - 0.5) * 1.2,
        sc: 0.55 + r() * 0.6,
      })),
    }));
  }, []);

  useLayoutEffect(() => {
    const c = new THREE.Color();
    let i = 0;
    for (const cl of data)
      for (const p of cl.puffs) {
        const b = 0.8 + 0.2 * clamp(p.oy + 0.5);
        c.setRGB(b, b, b);
        ref.current.setColorAt(i++, c);
      }
    ref.current.instanceColor!.needsUpdate = true;
  }, [data]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const m = ref.current;
    (m.material as THREE.MeshBasicMaterial).color.copy(CLOUD_COL);
    const speed = 1.5 + env.wind * 9 + env.storm * 8;
    const ovc = smoothstep(0.35, 0.95, env.cloud);
    let i = 0;
    for (const cl of data) {
      cl.x += dt * speed * (0.6 + cl.s * 0.4);
      if (cl.x > 430) cl.x = -430;
      const target = cl.thr < env.cloud * 1.02 ? 1 : 0;
      cl.vis += (target - cl.vis) * Math.min(1, dt * 0.7);
      const R = 14 * cl.s * (1 + ovc * 0.55);
      const sink = ovc * 9 + env.storm * 4;
      for (const p of cl.puffs) {
        const v = cl.vis < 0.01 ? 0 : cl.vis;
        dummy.position.set(cl.x + p.ox * R, cl.y - sink + p.oy * R * 0.8, cl.z + p.oz * R);
        const sc = R * p.sc * v;
        dummy.scale.set(sc * 1.5, sc * (0.62 - ovc * 0.18), sc);
        dummy.updateMatrix();
        m.setMatrixAt(i++, dummy.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N_CLOUDS * PUFFS]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial fog={false} toneMapped={false} />
    </instancedMesh>
  );
}

/* ============================================================
   CHUVA — linhas animadas 100% na GPU (zero custo de CPU)
   ============================================================ */
const RAIN_N = 4500;

function Rain() {
  const grp = useRef<THREE.Group>(null!);
  const lines = useRef<THREE.LineSegments>(null!);
  const fwd = useMemo(() => new THREE.Vector3(), []);

  const geo = useMemo(() => {
    const pos = new Float32Array(RAIN_N * 2 * 3);
    const tail = new Float32Array(RAIN_N * 2);
    const seed = new Float32Array(RAIN_N * 2);
    const r = mulberry32(3);
    for (let i = 0; i < RAIN_N; i++) {
      const x = (r() - 0.5) * 90;
      const y = r() * 34;
      const z = 3 + r() * 100;
      const s = r();
      for (let v = 0; v < 2; v++) {
        const o = i * 2 + v;
        pos[o * 3] = x;
        pos[o * 3 + 1] = y;
        pos[o * 3 + 2] = z;
        tail[o] = v;
        seed[o] = s;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aTail", new THREE.BufferAttribute(tail, 1));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return g;
  }, []);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSlant: { value: 0.15 },
          uH: { value: 34 },
          uLight: { value: 1 },
          uAlpha: { value: 0.5 },
        },
        vertexShader: /* glsl */ `
attribute float aTail; attribute float aSeed;
uniform float uTime; uniform float uSlant; uniform float uH;
varying float vTail;
void main(){
  vec3 p = position;
  p.y = mod(position.y - uTime * (24.0 + aSeed * 12.0), uH);
  p.x -= p.y * uSlant;
  float len = 0.7 + aSeed * 0.8;
  p += vec3(-uSlant * len, len, 0.0) * aTail;
  vTail = aTail;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform float uLight; uniform float uAlpha;
varying float vTail;
void main(){
  gl_FragColor = vec4(vec3(0.72, 0.8, 0.92) * uLight, uAlpha * (1.0 - vTail * 0.9));
}`,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    []
  );

  useFrame((st) => {
    const count = Math.floor(RAIN_N * env.wet * env.quality);
    const vis = count > 20;
    grp.current.visible = vis;
    if (!vis) return;
    lines.current.geometry.setDrawRange(0, count * 2);
    const u = mat.uniforms;
    u.uTime.value = st.clock.elapsedTime;
    u.uSlant.value = 0.08 + env.wind * 0.5;
    u.uLight.value = 0.3 + 0.7 * env.daylight + env.flash * 0.6;
    u.uAlpha.value = 0.32 + 0.18 * env.wet;
    st.camera.getWorldDirection(fwd);
    grp.current.position.set(st.camera.position.x, 0, st.camera.position.z);
    grp.current.rotation.y = Math.atan2(fwd.x, fwd.z);
  });

  return (
    <group ref={grp} visible={false}>
      <lineSegments ref={lines} geometry={geo} material={mat} frustumCulled={false} />
    </group>
  );
}

/* ============================================================
   NEVE — pontos suaves caindo
   ============================================================ */
const SNOW_N = 3200;

function Snow() {
  const grp = useRef<THREE.Group>(null!);
  const pts = useRef<THREE.Points>(null!);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  const { size, gl } = useThree();

  const geo = useMemo(() => {
    const pos = new Float32Array(SNOW_N * 3);
    const seed = new Float32Array(SNOW_N);
    const r = mulberry32(8);
    for (let i = 0; i < SNOW_N; i++) {
      pos[i * 3] = (r() - 0.5) * 80;
      pos[i * 3 + 1] = r() * 30;
      pos[i * 3 + 2] = 3 + r() * 80;
      seed[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return g;
  }, []);

  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uH: { value: 30 }, uK: { value: 800 }, uLight: { value: 1 } },
        vertexShader: /* glsl */ `
attribute float aSeed; uniform float uTime; uniform float uH; uniform float uK;
void main(){
  vec3 p = position;
  p.y = mod(position.y - uTime * (1.3 + aSeed * 1.4), uH);
  p.x += sin(uTime * 0.6 + aSeed * 40.0) * 1.3 + uTime * 0.0;
  p.z += cos(uTime * 0.5 + aSeed * 31.0) * 1.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = max(1.6, (0.12 + aSeed * 0.14) * uK / -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: /* glsl */ `
uniform float uLight;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.15, d);
  gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * uLight, a * 0.85);
}`,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    []
  );

  useFrame((st) => {
    const count = Math.floor(SNOW_N * env.snow * env.quality);
    const vis = count > 20;
    grp.current.visible = vis;
    if (!vis) return;
    pts.current.geometry.setDrawRange(0, count);
    mat.uniforms.uTime.value = st.clock.elapsedTime;
    mat.uniforms.uK.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(0.45));
    mat.uniforms.uLight.value = 0.35 + 0.65 * env.daylight;
    st.camera.getWorldDirection(fwd);
    grp.current.position.set(st.camera.position.x, 0, st.camera.position.z);
    grp.current.rotation.y = Math.atan2(fwd.x, fwd.z);
  });

  return (
    <group ref={grp} visible={false}>
      <points ref={pts} geometry={geo} material={mat} frustumCulled={false} />
    </group>
  );
}

/* ============================================================
   RAIO — fita irregular, visível só durante o flash
   ============================================================ */
function Bolt({ seed }: { seed: number }) {
  const geo = useMemo(() => {
    const r = mulberry32(Math.floor(seed * 1000) + 1);
    const x0 = (r() - 0.5) * 220;
    const z0 = -80 - r() * 80;
    const pts: [number, number, number][] = [];
    let x = x0;
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      pts.push([x, 85 - (85 * i) / steps, z0 + (r() - 0.5) * 4]);
      x += (r() - 0.5) * 12;
    }
    const pos: number[] = [];
    const idx: number[] = [];
    pts.forEach((p, i) => {
      const w = 0.9 * (1 - i / (steps + 4)) + 0.25;
      pos.push(p[0] - w, p[1], p[2], p[0] + w, p[1], p[2]);
      if (i < steps) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }, [seed]);

  return (
    <mesh geometry={geo} frustumCulled={false}>
      <meshBasicMaterial color="#eaf2ff" side={THREE.DoubleSide} fog={false} toneMapped={false} />
    </mesh>
  );
}
