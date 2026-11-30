import * as THREE from "three";
import type { WeatherData } from "@/lib/weather";
import { clamp } from "./terrain";

/** Uniforms compartilhados por todos os materiais da fazenda (vento, neve, molhado, crescimento) */
export const uniforms = {
  uTime: { value: 0 },
  uWind: { value: 0.25 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uIntro: { value: 0 },
};

export interface FxState {
  elev: number;
  day: number;
  night: number;
  golden: number;
  cloud: number;
  dark: number;
  rain: number;
  storm: number;
  snow: number;
  fog: number;
  wind: number;
  wet: number;
  temp: number;
  flash: number;
  windDir: number;
}

const zero = (): FxState => ({
  elev: 0.6,
  day: 1,
  night: 0,
  golden: 0,
  cloud: 0.2,
  dark: 0,
  rain: 0,
  storm: 0,
  snow: 0,
  fog: 0,
  wind: 0.25,
  wet: 0,
  temp: 24,
  flash: 0,
  windDir: 0,
});

/** Estado "vivo" (suavizado) lido por todos os componentes dentro do useFrame */
export const fx = {
  s: zero(),
  t: zero(),
  sunDir: new THREE.Vector3(-0.3, 0.8, -0.45).normalize(),
  sunDirT: new THREE.Vector3(-0.3, 0.8, -0.45).normalize(),
  snapped: false,
};

export type Category = "storm" | "rain" | "snow" | "fog" | "night" | "hot" | "cold" | "clear";

export function categoryNow(): Category {
  const s = fx.s;
  if (s.storm > 0.5) return "storm";
  if (s.rain > 0.3) return "rain";
  if (s.snow > 0.3) return "snow";
  if (s.fog > 0.5) return "fog";
  if (s.night > 0.6) return "night";
  if (s.temp > 31) return "hot";
  if (s.temp < 7) return "cold";
  return "clear";
}

/** Converte o clima real (Open-Meteo) + hora local do lugar em alvos de renderização */
export function setTarget(w: WeatherData | null) {
  const nowMin = w ? (w.minutesNow + (Date.now() - w.fetchedAt) / 60000) % 1440 : 12 * 60;
  const sr = w?.sunriseMin ?? 360;
  const ss = w?.sunsetMin ?? 1080;
  let frac: number;
  if (nowMin >= sr && nowMin <= ss) frac = (nowMin - sr) / Math.max(1, ss - sr);
  else {
    const nightLen = Math.max(1, 1440 - (ss - sr));
    const since = nowMin > ss ? nowMin - ss : nowMin + 1440 - ss;
    frac = 1 + since / nightLen;
  }
  const th = Math.PI * frac;
  fx.sunDirT.set(-Math.cos(th), Math.sin(th) * 0.8, -0.45).normalize();
  const t = fx.t;
  t.elev = fx.sunDirT.y;
  t.day = smoothstep(-0.02, 0.25, t.elev);
  t.night = smoothstep(0.05, -0.22, t.elev);
  t.golden = (1 - smoothstep(0, 0.45, t.elev)) * smoothstep(-0.2, 0.02, t.elev);

  const cond = w?.condition ?? "clear";
  const I = w?.intensity ?? 0;
  const cover = (w?.cloudCover ?? 20) / 100;
  t.rain = cond === "rain" ? 0.3 + 0.7 * I : cond === "storm" ? 0.75 + 0.25 * I : 0;
  t.storm = cond === "storm" ? 1 : 0;
  t.snow = cond === "snow" ? 0.35 + 0.65 * I : 0;
  t.fog = cond === "fog" ? 1 : 0;
  t.cloud = clamp(
    cond === "clear" ? cover * 0.9 : cond === "cloudy" ? Math.max(cover, 0.72) : cond === "fog" ? Math.max(0.5, cover) : Math.max(cover, 0.92),
  );
  t.dark =
    cond === "storm" ? 1 : cond === "rain" ? 0.45 + 0.4 * I : cond === "snow" ? 0.35 : cond === "cloudy" ? 0.3 + 0.2 * cover : cond === "fog" ? 0.3 : cover * 0.2;
  let wind = clamp((w?.windSpeed ?? 8) / 40);
  if (cond === "storm") wind = Math.max(wind, 0.85);
  if (cond === "rain") wind = Math.max(wind, 0.3);
  t.wind = wind;
  t.wet = cond === "rain" || cond === "storm" ? 1 : 0;
  t.temp = w?.temperature ?? 24;
  t.windDir = (((w?.windDirection ?? 90) + 180) * Math.PI) / 180;
}

function smoothstep(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function stepFx(dt: number) {
  const k = fx.snapped ? 1 - Math.exp(-dt * 0.7) : 1;
  const kWet = fx.snapped ? 1 - Math.exp(-dt * 0.15) : 1;
  const s = fx.s as unknown as Record<string, number>;
  const t = fx.t as unknown as Record<string, number>;
  for (const key of Object.keys(s)) {
    if (key === "flash") continue;
    const kk = key === "wet" ? kWet : key === "windDir" ? 1 : k;
    s[key] += (t[key] - s[key]) * kk;
  }
  fx.sunDir.lerp(fx.sunDirT, fx.snapped ? k : 1).normalize();
  fx.s.flash = Math.max(0, fx.s.flash - dt * 4.5);
  fx.snapped = true;
}
