/* ============================================================
   Clima em tempo real (Open-Meteo) — sem chave de API.
   - buildWeather(): normaliza a resposta da Open-Meteo (usado no servidor)
   - useWeather():   hook de cliente (geolocalização + refresh a cada 10 min)
   ============================================================ */

export type Condition = "clear" | "cloudy" | "rain" | "storm" | "fog" | "snow";

export interface WeatherData {
  condition: Condition;
  /** intensidade da precipitação 0..1 */
  intensity: number;
  /** cobertura de nuvens 0..100 */
  cloudCover: number;
  temperature: number;
  /** km/h */
  windSpeed: number;
  /** graus (de onde o vento sopra) */
  windDirection: number;
  humidity: number;
  isDay: boolean;
  /** minuto do dia (hora local do lugar) no momento da leitura */
  minutesNow: number;
  sunriseMin: number;
  sunsetMin: number;
  /** epoch ms em que a leitura foi feita (para avançar a hora localmente) */
  fetchedAt: number;
  source: "api" | "fallback";
}

export const DEFAULT_COORDS = { lat: -23.5505, lon: -46.6333 };

export function mapWeatherCode(code: number): { condition: Condition; intensity: number } {
  if (code === 0 || code === 1 || code === 2) return { condition: "clear", intensity: 0 };
  if (code === 3) return { condition: "cloudy", intensity: 0 };
  if (code === 45 || code === 48) return { condition: "fog", intensity: 0.5 };
  if (code >= 51 && code <= 57) return { condition: "rain", intensity: 0.25 };
  if (code === 61) return { condition: "rain", intensity: 0.4 };
  if (code === 63) return { condition: "rain", intensity: 0.65 };
  if (code === 65) return { condition: "rain", intensity: 0.95 };
  if (code === 66 || code === 67) return { condition: "rain", intensity: 0.6 };
  if (code === 71 || code === 85) return { condition: "snow", intensity: 0.35 };
  if (code === 73) return { condition: "snow", intensity: 0.65 };
  if (code === 75 || code === 86) return { condition: "snow", intensity: 0.95 };
  if (code === 77) return { condition: "snow", intensity: 0.4 };
  if (code === 80) return { condition: "rain", intensity: 0.45 };
  if (code === 81) return { condition: "rain", intensity: 0.7 };
  if (code === 82) return { condition: "rain", intensity: 1 };
  if (code >= 95) return { condition: "storm", intensity: 0.9 };
  return { condition: "clear", intensity: 0 };
}

const toMin = (s: string | undefined, fallback: number) => {
  if (!s) return fallback;
  const t = s.split("T")[1];
  if (!t) return fallback;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export function buildWeather(json: any): WeatherData {
  const c = json.current ?? {};
  const d = json.daily ?? {};
  const { condition, intensity } = mapWeatherCode(Number(c.weather_code ?? 0));
  return {
    condition,
    intensity,
    cloudCover: Number(c.cloud_cover ?? 20),
    temperature: Number(c.temperature_2m ?? 24),
    windSpeed: Number(c.wind_speed_10m ?? 8),
    windDirection: Number(c.wind_direction_10m ?? 90),
    humidity: Number(c.relative_humidity_2m ?? 60),
    isDay: Number(c.is_day ?? 1) === 1,
    minutesNow: toMin(c.time, 12 * 60),
    sunriseMin: toMin(d.sunrise?.[0], 6 * 60),
    sunsetMin: toMin(d.sunset?.[0], 18 * 60),
    fetchedAt: Date.now(),
    source: "api",
  };
}

export function fallbackWeather(): WeatherData {
  const now = new Date();
  return {
    condition: "clear",
    intensity: 0,
    cloudCover: 25,
    temperature: 24,
    windSpeed: 10,
    windDirection: 90,
    humidity: 60,
    isDay: true,
    minutesNow: now.getHours() * 60 + now.getMinutes(),
    sunriseMin: 6 * 60,
    sunsetMin: 18 * 60,
    fetchedAt: Date.now(),
    source: "fallback",
  };
}

