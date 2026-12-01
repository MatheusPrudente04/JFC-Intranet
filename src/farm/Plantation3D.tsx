import * as THREE from "three";
import { memo, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import type { WeatherState } from "../weather";
import { Environment } from "./Environment";
import { Field } from "./Field";
import { Terrain, Roads, Forest, Meadow, Pond, MudPatch, Critters, POND } from "./Scenery";
import { Barn, Silo, House, WindPump, HayBales, Coop, Trough, Fence } from "./Buildings";
import { Cow, Sheep, Pig, Horse, Chicken, Duck } from "./Animals";
import { Farmer, Dog, Tractor, Scarecrow } from "./People";

/* ============================================================
   CÂMERA — cinematográfica, sem interação do usuário.
   Oscila devagar; em telas largas desloca a cena para a esquerda
   (o cartão de login fica à direita).
   ============================================================ */
function Rig({ offsetScene }: { offsetScene: boolean }) {
  const { camera, size } = useThree();

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (offsetScene && size.width >= 1000) {
      cam.setViewOffset(size.width, size.height, size.width * 0.13, 0, size.width, size.height);
    } else {
      cam.clearViewOffset();
    }
    cam.updateProjectionMatrix();
  }, [camera, size, offsetScene]);

  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const aspect = size.width / size.height;
    const R = 50 * Math.min(1.9, Math.max(1, 1.45 / aspect));
    const az = 0.32 + Math.sin(t * 0.05) * 0.3;
    const el = 0.26 + Math.sin(t * 0.033) * 0.03;
    const tx = 0;
    const ty = 2.4;
    const tz = 5;
    camera.position.set(
      tx + R * Math.sin(az) * Math.cos(el),
      ty + R * Math.sin(el),
      tz + R * Math.cos(az) * Math.cos(el)
    );
    camera.lookAt(tx, ty, tz);
  });
  return null;
}

/* ============================================================
   FAZENDA — disposição de tudo
   ============================================================ */
const pastureA: [number, number][] = [[-53, -7], [-33.5, -7], [-33.5, 19], [-53, 19]];
const pastureB: [number, number][] = [[33.5, -7], [55, -7], [55, 19], [33.5, 19]];
const chickenYard: [number, number][] = [[-27, 24.5], [-12, 24.5], [-12, 35], [-27, 35]];
const pigPen: [number, number][] = [[16, 24.5], [31, 24.5], [31, 35], [16, 35]];

const Farm = memo(function Farm() {
  return (
    <>
      <Field />
      <Scarecrow position={[9, 0.2, -5.3]} />

      {/* construções */}
      <Barn position={[-47, 0, -29]} />
      <Silo position={[-37.5, 0, -30]} />
      <HayBales position={[-58, 0, -23]} />
      <House position={[44, 0, -29]} />
      <WindPump position={[22, 0, -27]} />

      {/* pasto A: vacas + cavalo */}
      <Fence pts={pastureA} />
      <Cow area={[-51, -36, -5, 17]} />
      <Cow area={[-51, -36, -5, 17]} />
      <Cow area={[-51, -36, -5, 17]} brown scale={0.95} />
      <Horse area={[-51, -36, -5, 17]} />
      <Trough position={[-52, 0, 4]} rotation={Math.PI / 2} />

      {/* pasto B: ovelhas */}
      <Fence pts={pastureB} />
      <Sheep area={[35, 53.5, -5, 17]} />
      <Sheep area={[35, 53.5, -5, 17]} />
      <Sheep area={[35, 53.5, -5, 17]} />
      <Sheep area={[35, 53.5, -5, 17]} />
      <Sheep area={[35, 53.5, -5, 17]} scale={0.7} />
      <Trough position={[54, 0, 4]} rotation={Math.PI / 2} />

      {/* galinheiro */}
      <Fence pts={chickenYard} />
      <Coop position={[-19.5, 0, 33.4]} rotation={Math.PI} />
      <Chicken area={[-26, -13, 26, 33]} />
      <Chicken area={[-26, -13, 26, 33]} color="#a8602e" />
      <Chicken area={[-26, -13, 26, 33]} color="#2b2420" />
      <Chicken area={[-26, -13, 26, 33]} color="#c78d4a" />
      <Chicken area={[-26, -13, 26, 33]} color="#f4f1ea" />
      <Chicken area={[-26, -13, 26, 33]} color="#8a3a1e" rooster />

      {/* chiqueiro */}
      <Fence pts={pigPen} />
      <MudPatch position={[23.5, 0, 29]} r={[4.5, 3.3]} />
      <Pig area={[17.5, 29.5, 26, 33.5]} />
      <Pig area={[17.5, 29.5, 26, 33.5]} />
      <Pig area={[17.5, 29.5, 26, 33.5]} scale={0.75} />
      <Trough position={[27, 0, 34]} />

      {/* lagoa */}
      <Pond />
      <Duck pond={POND} />
      <Duck pond={POND} />
      <Duck pond={POND} />

      {/* gente */}
      <Farmer
        leader
        o={{ x0: -26, x1: 26, z: 20.6, speed: 0.95, offset: 10, shirt: "#e0a43a", pants: "#4a5b7a", hat: "#d8bd72", skin: "#e2b48c", umbrella: "#2d4a7a" }}
      />
      <Dog />
      <Farmer
        o={{ x0: -23, x1: 23, z: 3.3, speed: 0.6, offset: 4, shirt: "#4f8fbd", pants: "#5a4a38", hat: "#c9ae62", skin: "#c99673", umbrella: "#7a2d2d" }}
      />
      <Tractor />
    </>
  );
});

/* ============================================================
   EXPORT
   ============================================================ */
export default function Plantation3D({
  weather,
  className = "",
  offsetScene = true,
}: {
  weather: WeatherState;
  className?: string;
  offsetScene?: boolean;
}) {
  const [level, setLevel] = useState(0); // 0 alto · 1 dpr menor · 2 sem sombras

  return (
    <div className={`absolute inset-0 ${className}`} aria-hidden="true">
      <Canvas
        shadows={level < 2}
        dpr={level === 0 ? [1, 1.5] : 1}
        camera={{ position: [17, 14, 55], fov: 52, near: 0.5, far: 2000 }}
        gl={{ antialias: level === 0, powerPreference: "high-performance" }}
        style={{ pointerEvents: "none" }}
      >
        <PerformanceMonitor onDecline={() => setLevel((l) => Math.min(2, l + 1))} flipflops={4} />
        <Environment wx={weather} low={level >= 1} />
        <Rig offsetScene={offsetScene} />
        <Terrain />
        <Roads />
        <Forest />
        <Meadow />
        <Farm />
        <Critters />
      </Canvas>
    </div>
  );
}
