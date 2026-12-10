import { useCallback, useEffect, useRef, useState } from "react";

/* ============================================================
   Clima em tempo real (Open-Meteo) -> estado simplificado da cena
   ============================================================ */

export type Condition =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "storm"
  | "snow";

export interface WeatherState {
  condition: Condition;
  /** intensidade da precipitacao 0..1 */
  precip: number;
  /** cobertura de nuvens 0..1 */
  cloud: number;
  /** vento 0..1 (0 = calmo, 1 = >= 45 km/h) */
  wind: number;
  /** 0 = noite fechada, 1 = dia pleno (com rampa no crepusculo) */
  daylight: number;
  /** posicao do sol no arco (0 = nascente, 1 = poente) */
  sunF: number;
  /** posicao da lua no arco da noite (0..1) */
  moonF: number;
  temperature: number;
}

export const DEFAULT_WEATHER: WeatherState = {
  condition: "clear",
  precip: 0,
  cloud: 0.18,
  wind: 0.25,
  daylight: 1,
  sunF: 0.3,
  moonF: 0.4,
  temperature: 24,
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Codigos WMO -> condicao + intensidade */
function fromCode(code: number): { condition: Condition; precip: number } {
  if (code === 0) return { condition: "clear", precip: 0 };
  if (code === 1) return { condition: "clear", precip: 0 };
  if (code === 2) return { condition: "partly", precip: 0 };
  if (code === 3) return { condition: "cloudy", precip: 0 };
  if (code === 45 || code === 48) return { condition: "fog", precip: 0 };
  if (code >= 51 && code <= 55) return { condition: "drizzle", precip: code === 51 ? 0.25 : code === 53 ? 0.35 : 0.5 };
  if (code === 56 || code === 57) return { condition: "drizzle", precip: 0.5 };
  if (code === 61) return { condition: "rain", precip: 0.45 };
  if (code === 63) return { condition: "rain", precip: 0.75 };
  if (code === 65) return { condition: "rain", precip: 1 };
  if (code === 66) return { condition: "rain", precip: 0.6 };
  if (code === 67) return { condition: "rain", precip: 0.9 };
  if (code >= 71 && code <= 77) return { condition: "snow", precip: code === 71 ? 0.45 : code === 73 ? 0.7 : 1 };
  if (code === 80) return { condition: "rain", precip: 0.55 };
  if (code === 81) return { condition: "rain", precip: 0.8 };
  if (code === 82) return { condition: "rain", precip: 1 };
  if (code === 85) return { condition: "snow", precip: 0.6 };
  if (code === 86) return { condition: "snow", precip: 1 };
  if (code >= 95) return { condition: "storm", precip: 1 };
  return { condition: "clear", precip: 0 };
}

const toMin = (iso: string) => {
  const t = iso.split("T")[1] || "12:00";
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

interface OpenMeteoResponse {
  current: {
    time: string;
    temperature_2m: number;
    weather_code: number;
    cloud_cover: number;
    wind_speed_10m: number;
  };
  daily: { sunrise: string[]; sunset: string[] };
}

export function stateFromApi(r: OpenMeteoResponse): WeatherState {
  const c = r.current;
  const { condition, precip } = fromCode(c.weather_code);

  const minCloud: Record<Condition, number> = {
    clear: 0.05,
    partly: 0.4,
    cloudy: 0.85,
    fog: 0.7,
    drizzle: 0.8,
    rain: 0.9,
    storm: 1,
    snow: 0.9,
  };
  let cloud = minCloud[condition];
  if (condition === "clear" || condition === "partly") {
    cloud = Math.max(cloud, clamp((c.cloud_cover / 100) * 0.9));
    if (condition === "clear") cloud = Math.min(cloud, 0.4);
  }

  const now = toMin(c.time);
  const sr = toMin(r.daily.sunrise[0]);
  const ss = toMin(r.daily.sunset[0]);
  const dayLen = Math.max(60, ss - sr);
  const ramp = 40;
  const daylight = smooth(sr - ramp, sr + ramp, now) * (1 - smooth(ss - ramp, ss + ramp, now));
  const sunF = clamp((now - sr) / dayLen);
  const nightLen = 1440 - dayLen;
  const sinceSunset = now >= ss ? now - ss : now + 1440 - ss;
  const moonF = clamp(sinceSunset / nightLen);

  return {
    condition,
    precip,
    cloud,
    wind: clamp(c.wind_speed_10m / 45),
    daylight,
    sunF,
    moonF,
    temperature: c.temperature_2m,
  };
}

/* ---------------- localizacao ---------------- */
type Coords = { lat: number; lon: number };

async function fetchWeather(c: Coords): Promise<WeatherState> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}` +
    `&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m` +
    `&daily=sunrise,sunset&timezone=auto&forecast_days=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("open-meteo " + res.status);
  return stateFromApi(await res.json());
}

/* ---------------- override de teste via URL ----------------
   ?clima=clear|partly|cloudy|fog|drizzle|rain|storm|snow
   &periodo=day|dawn|dusk|night
   (so para desenvolvimento; em producao vale a API)             */
function urlOverride(): WeatherState | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const clima = q.get("clima") as Condition | null;
  const periodo = q.get("periodo");
  if (!clima && !periodo) return null;
  const base: WeatherState = { ...DEFAULT_WEATHER };
  if (clima) {
    base.condition = clima;
    const table: Record<Condition, Partial<WeatherState>> = {
      clear: { precip: 0, cloud: 0.1, wind: 0.2 },
      partly: { precip: 0, cloud: 0.5, wind: 0.3 },
      cloudy: { precip: 0, cloud: 0.9, wind: 0.35 },
      fog: { precip: 0, cloud: 0.7, wind: 0.1 },
      drizzle: { precip: 0.35, cloud: 0.85, wind: 0.3 },
      rain: { precip: 0.8, cloud: 0.95, wind: 0.5 },
      storm: { precip: 1, cloud: 1, wind: 0.95 },
      snow: { precip: 0.7, cloud: 0.9, wind: 0.2 },
    };
    Object.assign(base, table[clima] ?? {});
  }
  if (periodo === "night") Object.assign(base, { daylight: 0, moonF: 0.35 });
  if (periodo === "dusk") Object.assign(base, { daylight: 0.55, sunF: 0.96 });
  if (periodo === "dawn") Object.assign(base, { daylight: 0.55, sunF: 0.03 });
  if (periodo === "day") Object.assign(base, { daylight: 1, sunF: 0.4 });
  return base;
}

export type LocationStatus = "idle" | "requesting" | "shared" | "denied" | "unavailable";

/** Hook: clima da localizacao atual do usuario, atualizado a cada minuto */
export function useLiveWeather() {
  const [weather, setWeather] = useState<WeatherState>(() => urlOverride() ?? DEFAULT_WEATHER);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("idle");
  const coords = useRef<Coords | null>(null);
  const watchId = useRef<number | null>(null);
  const requestId = useRef(0);
  const alive = useRef(false);

  const refreshWeather = useCallback(async (location: Coords) => {
    const currentRequestId = ++requestId.current;
    try {
      const currentWeather = await fetchWeather(location);
      if (alive.current && currentRequestId === requestId.current) setWeather(currentWeather);
    } catch {
      /* mantem o ultimo estado */
    }
  }, []);

  const requestLocation = useCallback(() => {
    if (urlOverride()) return;
    if (!("geolocation" in navigator)) {
      setLocationStatus("unavailable");
      return;
    }

    setLocationStatus("requesting");
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        if (!alive.current) return;
        const location = { lat: position.coords.latitude, lon: position.coords.longitude };
        coords.current = location;
        setLocationStatus("shared");
        void refreshWeather(location);
      },
      (error) => {
        if (!alive.current) return;
        if (error.code === error.PERMISSION_DENIED) setLocationStatus("denied");
        else if (!coords.current) setLocationStatus("unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 }
    );
  }, [refreshWeather]);

  useEffect(() => {
    alive.current = true;
    requestLocation();
    const timer = setInterval(() => {
      if (coords.current) void refreshWeather(coords.current);
    }, 60 * 1000);

    return () => {
      alive.current = false;
      clearInterval(timer);
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [refreshWeather, requestLocation]);

  return { weather, locationStatus, requestLocation };
}
