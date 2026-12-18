import * as THREE from "three";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import type { WeatherState } from "../weather";
import { Environment } from "./Environment";
import { Field, PlantationPatch } from "./Field";
import { Terrain, Roads, Forest, Meadow, Pond, Critters } from "./Scenery";
import { Barn, Silo, House, WindPump, HayBales, Coop, Trough, Fence, FarmSign } from "./Buildings";
import { Farmer, Tractor, Scarecrow } from "./People";

type NavigatorWithMemory = Navigator & { deviceMemory?: number };

function getInitialQuality() {
  if (typeof navigator === "undefined") return 2;
  const device = navigator as NavigatorWithMemory;
  const cores = device.hardwareConcurrency ?? 8;
  const memory = device.deviceMemory ?? 8;
  const smallScreen = window.matchMedia("(max-width: 768px)").matches;
  return cores <= 4 || memory <= 4 || smallScreen ? 2 : 0;
}

function FpsThrottle({ fps = 30 }: { fps?: number }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      if (document.hidden) {
        if (timer !== undefined) clearInterval(timer);
        timer = undefined;
        return;
      }
      if (timer === undefined) {
        invalidate();
        timer = setInterval(invalidate, 1000 / fps);
      }
    };

    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      if (timer !== undefined) clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [fps, invalidate]);

  return null;
}

function AnimationClock({ isPlaying }: { isPlaying: boolean }) {
  const clock = useThree((state) => state.clock);
  const elapsedTime = useRef(5);
  const initialized = useRef(false);

  useLayoutEffect(() => {
    if (isPlaying) {
      clock.start();
      clock.elapsedTime = elapsedTime.current;
    } else {
      clock.stop();
      if (initialized.current) {
        elapsedTime.current = clock.elapsedTime;
      } else {
        clock.elapsedTime = elapsedTime.current;
      }
    }
    initialized.current = true;
  }, [clock, isPlaying]);

  return null;
}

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
      <FarmSign position={[-33, 0, -12]} />

      {/* plantio no antigo pasto A */}
      <Fence pts={pastureA} />
      <PlantationPatch bounds={[-52, -30, -6, 18]} />
      <Trough position={[-52, 0, 4]} rotation={Math.PI / 2} />

      {/* plantio no antigo pasto B */}
      <Fence pts={pastureB} />
      <PlantationPatch bounds={[34.5, 54, -6, 18]} />
      <Trough position={[54, 0, 4]} rotation={Math.PI / 2} />

      {/* plantio no antigo galinheiro */}
      <Fence pts={chickenYard} />
      <Coop position={[-19.5, 0, 33.4]} rotation={Math.PI} />
      <PlantationPatch bounds={[-26, -13, 25.3, 31.7]} />

      {/* plantio no antigo chiqueiro */}
      <Fence pts={pigPen} />
      <PlantationPatch bounds={[17, 30, 25.3, 33.5]} />
      <Trough position={[27, 0, 34]} />

      {/* lagoa */}
      <Pond />

      {/* gente */}
      <Farmer
        leader
        o={{ x0: -26, x1: 26, z: 20.6, speed: 0.95, offset: 10, shirt: "#e0a43a", pants: "#4a5b7a", hat: "#d8bd72", skin: "#e2b48c", umbrella: "#2d4a7a" }}
      />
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
  isPlaying,
  className = "",
  offsetScene = true,
}: {
  weather: WeatherState;
  isPlaying: boolean;
  className?: string;
  offsetScene?: boolean;
}) {
  const [level, setLevel] = useState(getInitialQuality);

  return (
    <div className={`absolute inset-0 ${className}`} aria-hidden="true">
      <Canvas
        shadows={level === 0}
        dpr={level === 0 ? [1.5, 2] : 1.5}
        frameloop={isPlaying && level !== 2 ? "always" : "demand"}
        camera={{ position: [17, 14, 55], fov: 52, near: 0.5, far: 2000 }}
        gl={{
          antialias: true,
          powerPreference: "low-power",
          stencil: false,
          alpha: false,
          depth: true,
        }}
        style={{ pointerEvents: "none" }}
      >
        <AnimationClock isPlaying={isPlaying} />
        <PerformanceMonitor
          onDecline={() => setLevel((current) => Math.min(2, current + 1))}
          flipflops={4}
        />
        {isPlaying && level === 2 && <FpsThrottle fps={30} />}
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
