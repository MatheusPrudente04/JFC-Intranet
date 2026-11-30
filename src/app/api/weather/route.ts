import { buildWeather } from "@/lib/weather";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const lat = Number(searchParams.get("lat"));
  const lon = Number(searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return Response.json({ error: "invalid coordinates" }, { status: 400 });
  }

  const url =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat}&longitude=${lon}` +
    "&current=temperature_2m,relative_humidity_2m,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m" +
    "&daily=sunrise,sunset&timezone=auto&forecast_days=1";

  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`open-meteo ${r.status}`);
    const json = await r.json();
    return Response.json(buildWeather(json));
  } catch {
    return Response.json({ error: "weather unavailable" }, { status: 502 });
  }
}
