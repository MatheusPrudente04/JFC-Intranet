"use client";
import * as THREE from "three";
import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useWeather } from "@/lib/use-weather";
import type { WeatherData } from "@/lib/weather";
import { FxDriver, Lightning, Lights, Rain, SkyDome, Snow } from "./Atmosphere";
import { Terrain, Roads, Pond, Forest, FarmTrees, Meadow } from "./Terrain";
import { Crops } from "./Crops";
import { Barn, House, WindPump, Coop, Shelter, Fences, Scarecrow, ChimneySmoke, NightLights } from "./Buildings";
import { Creatures } from "./Creatures";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Câmera cinematográfica: varre suavemente a fazenda, nunca mostra a "borda" do mundo */
function Rig({ cinematic }: { cinematic: boolean }) {
  const ref = useRef<any>(null);
  const dir = useRef(1);
  useFrame(() => {
    const c = ref.current;
    if (!c) return;
    const az = c.getAzimuthalAngle();
    if (az > 0.7) dir.current = -1;
    if (az < -0.55) dir.current = 1;
    c.autoRotateSpeed = dir.current * 0.28;
  });
  return (
    <OrbitControls
      ref={ref}
      target={[0, 9, -10]}
      enableDamping
      dampingFactor={0.06}
      enablePan={false}
      enableZoom={false}
      minPolarAngle={1.1}
      maxPolarAngle={1.5}
      minAzimuthAngle={-1.1}
      maxAzimuthAngle={1.1}
      autoRotate={cinematic}
      autoRotateSpeed={0.28}
    />
  );
}

function Scene({ weather, cinematic }: { weather: WeatherData | null; cinematic: boolean }) {
  return (
    <>
      <FxDriver weather={weather} />
      <SkyDome />
      <Lights />

      <Terrain />
      <Roads />
      <Crops />
      <Pond />
      <Forest />
      <FarmTrees />
      <Meadow />

      <Barn />
      <House />
      <WindPump />
      <Coop />
      <Shelter />
      <Fences />
      <Scarecrow />
      <ChimneySmoke />
      <NightLights />

      <Creatures />

      <Rain />
      <Snow />
      <Lightning />

      <Rig cinematic={cinematic} />
    </>
  );
}

/**
 * Plantation3D — fazenda 3D viva, sem cliques.
 *
 * O clima e o horário vêm da Open-Meteo (geolocalização do navegador, com
 * fallback). Você também pode passar `weather` para controlar de fora.
 */
export default function Plantation3D({
  height = "100%",
  weather: weatherProp,
  lat,
  lon,
  cinematic = true,
  className = "",
}: {
  height?: string | number;
  weather?: WeatherData | null;
  lat?: number;
  lon?: number;
  cinematic?: boolean;
  className?: string;
}) {
  const fetched = useWeather({ lat, lon, enabled: weatherProp === undefined });
  const weather = weatherProp !== undefined ? weatherProp : fetched;
  return (
    <div className={`relative w-full overflow-hidden bg-[#0a1420] ${className}`} style={{ height }}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [30, 19, 72], fov: 42, near: 0.8, far: 6000 }}
        gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping }}
      >
        <Scene weather={weather} cinematic={cinematic} />
      </Canvas>
    </div>
  );
}
