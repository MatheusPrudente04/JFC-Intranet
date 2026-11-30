"use client";
import { useEffect, useState } from "react";
import { DEFAULT_COORDS, fallbackWeather } from "./weather";
import type { Condition, WeatherData } from "./weather";

/** Útil apenas para testes: ?clima=storm&hora=19 */
function applyOverride(w: WeatherData): WeatherData {
  if (typeof window === "undefined") return w;
  const q = new URLSearchParams(window.location.search);
  const clima = q.get("clima");
  const hora = q.get("hora");
  let out = w;
  const valid: Condition[] = ["clear", "cloudy", "rain", "storm", "fog", "snow"];
  if (clima && (valid as string[]).includes(clima)) {
    out = {
      ...out,
      condition: clima as Condition,
      intensity: clima === "storm" ? 0.95 : clima === "rain" ? 0.7 : clima === "snow" ? 0.7 : 0.5,
      cloudCover: clima === "clear" ? 15 : 90,
      windSpeed: clima === "storm" ? 38 : out.windSpeed,
    };
  }
  if (hora !== null && !Number.isNaN(Number(hora))) {
    out = { ...out, minutesNow: Number(hora) * 60, fetchedAt: Date.now() };
  }
  return out;
}

export function useWeather(opts: { lat?: number; lon?: number; enabled?: boolean; refreshMs?: number } = {}) {
  const { lat, lon, enabled = true, refreshMs = 10 * 60 * 1000 } = opts;
  const [weather, setWeather] = useState<WeatherData | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = async (la: number, lo: number) => {
      try {
        const r = await fetch(`/api/weather?lat=${la}&lon=${lo}`, { cache: "no-store" });
        if (!r.ok) throw new Error("weather");
        const j = (await r.json()) as WeatherData;
        if (!cancelled) setWeather(applyOverride(j));
      } catch {
        if (!cancelled) setWeather((prev) => prev ?? applyOverride(fallbackWeather()));
      }
    };
    const start = (la: number, lo: number) => {
      if (cancelled) return;
      load(la, lo);
      timer = setInterval(() => load(la, lo), refreshMs);
    };

    if (lat != null && lon != null) start(lat, lon);
    else if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => start(p.coords.latitude, p.coords.longitude),
        () => start(DEFAULT_COORDS.lat, DEFAULT_COORDS.lon),
        { timeout: 6000, maximumAge: 30 * 60 * 1000 },
      );
    } else start(DEFAULT_COORDS.lat, DEFAULT_COORDS.lon);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [lat, lon, enabled, refreshMs]);

  return weather;
}
