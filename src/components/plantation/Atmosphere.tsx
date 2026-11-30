"use client";
import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import type { WeatherData } from "@/lib/weather";
import { fx, setTarget, stepFx, uniforms } from "./fx";
import type { FxState } from "./fx";
import { clamp, lerp, smooth } from "./terrain";
import { radialTexture } from "./materials";

const K = (h: string) => new THREE.Color(h);
const _a = new THREE.Color();
const _b = new THREE.Color();
const pal = {
  fogDay: K("#cfe0ee"),
  fogGold: K("#f2bb92"),
  fogNight: K("#0c1428"),
  gray: K("#9aa4ab"),
  stormG: K("#4a525b"),
  mist: K("#bcc3c7"),
  snowC: K("#d6dce2"),
};
export const fogColor = new THREE.Color();

function computeFog(s: FxState, out: THREE.Color) {
  out.copy(pal.fogNight).lerp(pal.fogDay, s.day);
  out.lerp(pal.fogGold, s.golden * 0.85);
  _a.copy(pal.gray).lerp(pal.stormG, s.storm).multiplyScalar(0.05 + 0.95 * s.day);
  out.lerp(_a, Math.min(1, s.dark * 0.8));
  _b.copy(pal.mist).multiplyScalar(0.12 + 0.88 * s.day);
  out.lerp(_b, s.fog * 0.85);
  _b.copy(pal.snowC).multiplyScalar(0.15 + 0.85 * s.day);
  out.lerp(_b, s.snow * 0.6);
}

/* ---------------- driver global: suaviza o clima, atualiza névoa e uniforms ---------------- */
export function FxDriver({ weather }: { weather: WeatherData | null }) {
  const { scene, gl } = useThree();
  const wRef = useRef(weather);
  const acc = useRef(0);

  useEffect(() => {
    scene.fog = new THREE.Fog("#cfe0ee", 60, 560);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 0.92;
  }, [scene, gl]);

  useEffect(() => {
    wRef.current = weather;
    if (weather) fx.snapped = false;
    setTarget(weather);
  }, [weather]);

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    acc.current += dt;
    if (acc.current > 5) {
      acc.current = 0;
      setTarget(wRef.current);
    }
    stepFx(dt);
    const s = fx.s;
    uniforms.uTime.value = st.clock.elapsedTime;
    uniforms.uWind.value = s.wind;
    uniforms.uSnow.value = s.snow;
    uniforms.uWet.value = s.wet;
    uniforms.uIntro.value = Math.min(2.6, st.clock.elapsedTime * 0.5);

    computeFog(s, fogColor);
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.color.copy(fogColor);
      const mist = Math.max(s.fog, 0);
      let near = lerp(70, 6, mist);
      let far = lerp(480, 85, mist);
      far *= 1 - 0.45 * s.rain - 0.25 * s.snow;
      near *= 1 - 0.5 * s.rain;
      fog.near = near;
      fog.far = Math.max(far, near + 30);
    }
  });
  return null;
}

/* ---------------- céu, nuvens, estrelas, lua ---------------- */
const CLOUD_VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const CLOUD_FRAG = /* glsl */ `
uniform float uCover; uniform float uDark; uniform float uFlash; uniform float uHaze;
uniform vec3 uLight; uniform vec3 uShade; uniform vec3 uFog; uniform vec2 uSun2; uniform vec2 uDrift;
varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1.0,0.0)), f.x), mix(h(i+vec2(0.0,1.0)), h(i+vec2(1.0,1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5; float s = 0.0; for(int i=0;i<5;i++){ s += a*n(p); p = p*2.02 + vec2(1.7,9.2); a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  if (y < -0.02) discard;
  vec2 p = d.xz / (max(y,0.0) + 0.14) * 1.1 + uDrift;
  float c = fbm(p * 0.9);
  float thr = mix(0.80, 0.28, uCover);
  float dens = smoothstep(thr, thr + 0.22, c);
  float c2 = fbm(p * 0.9 + uSun2 * 0.12);
  float shade = clamp(0.62 + (c - c2) * 3.2, 0.0, 1.0);
  vec3 col = mix(uShade, uLight, shade);
  col *= 1.0 - 0.55 * uDark;
  col += vec3(0.75, 0.8, 1.0) * uFlash * dens;
  float fade = smoothstep(0.0, 0.2, y);
  float alpha = dens * fade * mix(0.88, 1.0, uCover);
  float haze = (1.0 - smoothstep(0.0, 0.3, y)) * uHaze;
  col = mix(col, uFog, haze);
  alpha = max(alpha, haze * 0.92);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function moonTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  x.fillStyle = "#efeadb";
  x.fillRect(0, 0, 256, 256);
  const spots: [number, number, number][] = [
    [90, 100, 40], [160, 80, 30], [140, 170, 46], [70, 180, 24], [190, 140, 20], [110, 50, 18],
  ];
  for (const [px, py, r] of spots) {
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, "rgba(120,125,140,0.35)");
    g.addColorStop(1, "rgba(120,125,140,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const cDay = K("#ffffff");
const cGold = K("#ffb98a");
const cNight = K("#26335f");
const lightCol = new THREE.Color();
const shadeCol = new THREE.Color();

export function SkyDome() {
  const sky = useMemo(() => {
    const s = new Sky();
    s.scale.setScalar(4500);
    s.renderOrder = -10;
    return s;
  }, []);
  const stars = useRef<THREE.Points>(null!);
  const moon = useRef<THREE.Mesh>(null!);
  const glow = useRef<THREE.Sprite>(null!);
  const drift = useRef(new THREE.Vector2(0, 0));

  const starGeo = useMemo(() => {
    const n = 2600;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      p[i * 3] = Math.cos(a) * r * 2100;
      p[i * 3 + 1] = Math.abs(u) * 2100;
      p[i * 3 + 2] = Math.sin(a) * r * 2100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  const moonTex = useMemo(() => moonTexture(), []);
  const glowTex = useMemo(() => radialTexture("rgba(200,215,255,0.9)", "rgba(200,215,255,0)"), []);

  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        uniforms: {
          uCover: { value: 0.2 },
          uDark: { value: 0 },
          uFlash: { value: 0 },
          uHaze: { value: 0.75 },
          uLight: { value: new THREE.Color("#ffffff") },
          uShade: { value: new THREE.Color("#8b9ab0") },
          uFog: { value: fogColor },
          uSun2: { value: new THREE.Vector2(0, 0) },
          uDrift: { value: new THREE.Vector2(0, 0) },
        },
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
      }),
    [],
  );

  useFrame((st, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const s = fx.s;
    const u = sky.material.uniforms;
    u.sunPosition.value.copy(fx.sunDir);
    u.turbidity.value = 2 + 7 * s.dark;
    u.rayleigh.value = 0.9 + 2.2 * s.golden;
    u.mieCoefficient.value = 0.005;
    u.mieDirectionalG.value = 0.8;

    // nuvens
    const cu = cloudMat.uniforms;
    cu.uCover.value = s.cloud;
    cu.uDark.value = s.dark;
    cu.uFlash.value = s.flash * 0.9;
    cu.uHaze.value = 0.7 + 0.3 * s.fog;
    lightCol.copy(cNight).lerp(cDay, s.day).lerp(cGold, s.golden * 0.8);
    shadeCol.copy(lightCol).multiplyScalar(0.62);
    shadeCol.b = Math.min(1, shadeCol.b * 1.12);
    cu.uLight.value.copy(lightCol);
    cu.uShade.value.copy(shadeCol);
    const sp = 0.003 + 0.014 * s.wind;
    drift.current.x += Math.cos(s.windDir) * sp * dt * 3;
    drift.current.y += Math.sin(s.windDir) * sp * dt * 3;
    cu.uDrift.value.copy(drift.current);
    cu.uSun2.value.set(fx.sunDir.x, fx.sunDir.z).normalize();

    // estrelas
    const sm = stars.current.material as THREE.PointsMaterial;
    const so = s.night * (1 - s.cloud * 0.95) * (1 - s.fog * 0.8);
    sm.opacity = so;
    stars.current.visible = so > 0.01;
    stars.current.rotation.y = st.clock.elapsedTime * 0.002;

    // lua
    const my = -fx.sunDir.y;
    moon.current.position.set(-fx.sunDir.x * 1900, my * 1900 + 40, -fx.sunDir.z * 1900);
    const mo = smooth(-0.05, 0.12, my) * (1 - s.cloud * 0.95) * (1 - s.fog * 0.9);
    (moon.current.material as THREE.MeshBasicMaterial).opacity = mo;
    moon.current.visible = mo > 0.01;
    glow.current.position.copy(moon.current.position);
    (glow.current.material as THREE.SpriteMaterial).opacity = mo * 0.55;
    glow.current.visible = mo > 0.01;
  });

  return (
    <group>
      <primitive object={sky} />
      <points ref={stars} geometry={starGeo} renderOrder={-9} frustumCulled={false}>
        <pointsMaterial color="#ffffff" size={1.7} sizeAttenuation={false} transparent depthWrite={false} fog={false} opacity={0} />
      </points>
      <mesh ref={moon} renderOrder={-8} frustumCulled={false}>
        <sphereGeometry args={[70, 24, 18]} />
        <meshBasicMaterial map={moonTex} transparent fog={false} toneMapped={false} depthWrite={false} />
      </mesh>
      <sprite ref={glow} scale={[620, 620, 1]} renderOrder={-8}>
        <spriteMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} toneMapped={false} />
      </sprite>
      <mesh material={cloudMat} renderOrder={-7} frustumCulled={false}>
        <sphereGeometry args={[2000, 40, 24]} />
      </mesh>
    </group>
  );
}

/* ---------------- luzes: sol, lua, ambiente ---------------- */
const sk = { night: K("#1a2a5e"), day: K("#a9cdf5"), gold: K("#ffb08a"), gray: K("#8f9aa5") };
const gr = { night: K("#0b120c"), day: K("#4d5e34"), gold: K("#4a3b2a") };
const sunWhite = K("#fff4e0");
const sunOrange = K("#ff9a55");

export function Lights() {
  const sun = useRef<THREE.DirectionalLight>(null!);
  const moon = useRef<THREE.DirectionalLight>(null!);
  const amb = useRef<THREE.AmbientLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);

  useFrame(() => {
    const s = fx.s;
    const sunI = 2.5 * smooth(-0.03, 0.3, s.elev) * (1 - 0.8 * s.dark);
    sun.current.position.copy(fx.sunDir).multiplyScalar(140);
    sun.current.intensity = sunI + s.flash * 3;
    sun.current.color.copy(sunOrange).lerp(sunWhite, smooth(0.02, 0.4, s.elev));

    moon.current.position.set(-fx.sunDir.x * 140, Math.abs(fx.sunDir.y) * 140 + 30, -fx.sunDir.z * 140);
    moon.current.intensity = 0.55 * s.night * (1 - 0.7 * s.dark);

    amb.current.color.set("#dfeaff").lerp(_a.set("#6677aa"), s.night);
    amb.current.intensity = lerp(0.12, 0.3, s.day) * (1 + 0.5 * s.dark) + s.flash * 1.5;

    const h = hemi.current;
    h.color.copy(sk.night).lerp(sk.day, s.day).lerp(sk.gold, s.golden * 0.7);
    _b.copy(sk.gray).multiplyScalar(0.12 + 0.88 * s.day);
    h.color.lerp(_b, s.dark * 0.8);
    h.groundColor.copy(gr.night).lerp(gr.day, s.day).lerp(gr.gold, s.golden * 0.6);
    h.intensity = lerp(0.3, 0.7, s.day) * (1 + 0.35 * s.dark);
  });

  return (
    <>
      <ambientLight ref={amb} intensity={0.3} />
      <hemisphereLight ref={hemi} args={["#a9cdf5", "#4d5e34", 0.6]} />
      <directionalLight
        ref={sun}
        castShadow
        intensity={2.5}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-85}
        shadow-camera-right={85}
        shadow-camera-top={85}
        shadow-camera-bottom={-85}
        shadow-camera-near={10}
        shadow-camera-far={320}
        shadow-bias={-0.0006}
        shadow-normalBias={0.05}
      />
      <directionalLight ref={moon} intensity={0} color="#9db4ff" />
    </>
  );
}

/* ---------------- chuva ---------------- */
const RAIN_VERT = /* glsl */ `
uniform float uTime; uniform float uInt; uniform vec3 uCenter; uniform vec2 uWindV;
attribute float aEnd; attribute float aRand;
varying float vA;
void main(){
  vec3 box = vec3(120.0, 60.0, 120.0);
  float speed = 30.0 + aRand * 10.0;
  vec3 vel = vec3(uWindV.x, -speed, uWindV.y);
  vec3 p = position + vel * uTime;
  p = mod(p - uCenter + box * 0.5, box) - box * 0.5 + uCenter;
  vec3 q = p - normalize(vel) * (1.0 + aRand * 0.7) * aEnd;
  vec4 mv = viewMatrix * vec4(q, 1.0);
  gl_Position = projectionMatrix * mv;
  float vis = step(aRand, uInt);
  float dist = length(mv.xyz);
  vA = vis * (1.0 - aEnd * 0.75) * (1.0 - smoothstep(35.0, 110.0, dist));
}`;
const RAIN_FRAG = /* glsl */ `
uniform float uBright; varying float vA;
void main(){ gl_FragColor = vec4(vec3(0.78, 0.85, 0.93) * uBright, vA * 0.42); }`;

export function Rain() {
  const ref = useRef<THREE.LineSegments>(null!);
  const { geo, mat } = useMemo(() => {
    const N = 14000;
    const pos = new Float32Array(N * 6);
    const end = new Float32Array(N * 2);
    const rnd = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = Math.random() * 120;
      const y = Math.random() * 60;
      const z = Math.random() * 120;
      const r = Math.random();
      for (let k = 0; k < 2; k++) {
        pos.set([x, y, z], (i * 2 + k) * 3);
        end[i * 2 + k] = k;
        rnd[i * 2 + k] = r;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    g.setAttribute("aRand", new THREE.BufferAttribute(rnd, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uInt: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uWindV: { value: new THREE.Vector2() },
        uBright: { value: 1 },
      },
    });
    return { geo: g, mat: m };
  }, []);
  const dir = useMemo(() => new THREE.Vector3(), []);

  useFrame((st) => {
    const s = fx.s;
    const on = s.rain > 0.02;
    ref.current.visible = on;
    if (!on) return;
    st.camera.getWorldDirection(dir);
    const u = mat.uniforms;
    u.uCenter.value.copy(st.camera.position).addScaledVector(dir, 48);
    u.uTime.value = st.clock.elapsedTime;
    u.uInt.value = s.rain;
    u.uWindV.value.set(Math.cos(s.windDir), Math.sin(s.windDir)).multiplyScalar(2 + 14 * s.wind);
    u.uBright.value = 0.3 + 0.7 * s.day;
  });

  return <lineSegments ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
}

/* ---------------- neve ---------------- */
const SNOW_VERT = /* glsl */ `
uniform float uTime; uniform float uInt; uniform float uScale; uniform vec3 uCenter; uniform vec2 uWindV;
attribute float aRand;
varying float vA;
void main(){
  vec3 box = vec3(100.0, 50.0, 100.0);
  vec3 vel = vec3(uWindV.x * 0.3, -1.5 - aRand, uWindV.y * 0.3);
  vec3 p = position + vel * uTime;
  p = mod(p - uCenter + box * 0.5, box) - box * 0.5 + uCenter;
  p.x += sin(uTime * 0.6 + aRand * 40.0) * 1.2;
  p.z += cos(uTime * 0.5 + aRand * 31.0) * 1.2;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(14.0, (0.07 + aRand * 0.07) * uScale / max(0.1, -mv.z));
  vA = step(aRand, uInt) * (1.0 - smoothstep(40.0, 100.0, length(mv.xyz)));
}`;
const SNOW_FRAG = /* glsl */ `
uniform float uBright; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.12, d);
  gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * uBright, a * vA * 0.9);
}`;

export function Snow() {
  const ref = useRef<THREE.Points>(null!);
  const { geo, mat } = useMemo(() => {
    const N = 7000;
    const pos = new Float32Array(N * 3);
    const rnd = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos.set([Math.random() * 100, Math.random() * 50, Math.random() * 100], i * 3);
      rnd[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aRand", new THREE.BufferAttribute(rnd, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uInt: { value: 0 },
        uScale: { value: 800 },
        uBright: { value: 1 },
        uCenter: { value: new THREE.Vector3() },
        uWindV: { value: new THREE.Vector2() },
      },
    });
    return { geo: g, mat: m };
  }, []);
  const dir = useMemo(() => new THREE.Vector3(), []);

  useFrame((st) => {
    const s = fx.s;
    const on = s.snow > 0.02;
    ref.current.visible = on;
    if (!on) return;
    st.camera.getWorldDirection(dir);
    const u = mat.uniforms;
    u.uCenter.value.copy(st.camera.position).addScaledVector(dir, 40);
    u.uTime.value = st.clock.elapsedTime;
    u.uInt.value = s.snow;
    const cam = st.camera as THREE.PerspectiveCamera;
    u.uScale.value = (st.size.height * st.viewport.dpr) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    u.uWindV.value.set(Math.cos(s.windDir), Math.sin(s.windDir)).multiplyScalar(2 + 10 * s.wind);
    u.uBright.value = 0.45 + 0.55 * s.day;
  });

  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
}

/* ---------------- relâmpagos (somente em tempestade) ---------------- */
export function Lightning() {
  const bolt = useRef<THREE.Group>(null!);
  const st = useRef({ next: 5, t: -1, f2: false, f3: false });
  const geos = useMemo(() => [new THREE.BufferGeometry(), new THREE.BufferGeometry()], []);

  const buildBolt = () => {
    const x0 = (Math.random() - 0.5) * 320;
    const z0 = -120 - Math.random() * 160;
    const pts: number[] = [];
    let x = x0;
    let z = z0;
    let y = 190;
    const branch = (bx: number, by: number, bz: number, depth: number) => {
      let px = bx;
      let py = by;
      let pz = bz;
      const steps = 6 + Math.floor(Math.random() * 4);
      for (let i = 0; i < steps; i++) {
        const nx = px + (Math.random() - 0.5) * 22;
        const ny = py - (depth ? 12 : 20) - Math.random() * 8;
        const nz = pz + (Math.random() - 0.5) * 10;
        pts.push(px, py, pz, nx, ny, nz);
        if (!depth && Math.random() < 0.28) branch(nx, ny, nz, 1);
        px = nx;
        py = ny;
        pz = nz;
        if (py < 0) break;
      }
    };
    branch(x, y, z, 0);
    x = 0;
    const arr = new Float32Array(pts);
    geos.forEach((g, i) => {
      const a = arr.slice();
      for (let k = 0; k < a.length; k += 3) a[k] += i * 0.6;
      g.setAttribute("position", new THREE.BufferAttribute(a, 3));
      g.computeBoundingSphere();
    });
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const s = fx.s;
    const o = st.current;
    if (o.t < 0) {
      bolt.current.visible = false;
      if (s.storm > 0.6) {
        o.next -= dt;
        if (o.next <= 0) {
          buildBolt();
          o.t = 0;
          o.f2 = o.f3 = false;
          fx.s.flash = 1;
          bolt.current.visible = true;
          o.next = 6 + Math.random() * 16;
        }
      }
      return;
    }
    o.t += dt;
    if (!o.f2 && o.t > 0.13) {
      o.f2 = true;
      fx.s.flash = 0.9;
    }
    if (!o.f3 && o.t > 0.26 && Math.random() < 0.6) {
      o.f3 = true;
      fx.s.flash = 0.7;
    }
    if (o.t > 0.4) {
      o.t = -1;
      bolt.current.visible = false;
    }
  });

  return (
    <group ref={bolt} visible={false}>
      {geos.map((g, i) => (
        <lineSegments key={i} geometry={g} frustumCulled={false}>
          <lineBasicMaterial color="#e8f0ff" fog={false} toneMapped={false} transparent opacity={0.95} />
        </lineSegments>
      ))}
    </group>
  );
}

export { clamp };
