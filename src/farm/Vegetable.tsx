import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";

export type VegetableVariety = "repolho" | "couve" | "alface" | "brocolis";

type Palette = { outer: string; inner: string; stem: string };

const PALETTES: Record<VegetableVariety, Palette> = {
  repolho: { outer: "#6c9754", inner: "#a8c982", stem: "#8ba96c" },
  couve: { outer: "#3f6b4a", inner: "#7fa766", stem: "#94ab7d" },
  alface: { outer: "#8ebd62", inner: "#d5e7a6", stem: "#a9bf85" },
  brocolis: { outer: "#3d6a40", inner: "#5f8f52", stem: "#a9bf8f" },
};

function rand(seed: number) {
  const v = Math.sin(seed * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

type Leaf = {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
};

function makeRosette(palette: Palette, seed: number, layers: number, open: number): Leaf[] {
  const leaves: Leaf[] = [];

  for (let layer = 0; layer < layers; layer++) {
    const count = layer === 0 ? 7 : 5;
    const height = 0.2 + layer * 0.15;
    const spread = (1 - layer * 0.16) * open;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + layer * 0.7 + rand(seed + i) * 0.25;
      const tilt = 0.52 - layer * 0.14 + rand(seed + i + 7) * 0.12;
      const size = 0.34 - layer * 0.04;

      leaves.push({
        position: [Math.cos(angle) * spread, height, Math.sin(angle) * spread],
        rotation: [Math.cos(angle) * tilt, -angle, Math.sin(angle) * tilt],
        scale: [size, 0.085, size * 1.5],
        color: (i + layer) % 3 === 0 ? palette.inner : palette.outer,
      });
    }
  }

  return leaves;
}

function LeafBlob({ leaf }: { leaf: Leaf }) {
  return (
    <mesh position={leaf.position} rotation={leaf.rotation} scale={leaf.scale} castShadow receiveShadow>
      <sphereGeometry args={[1, 7, 5]} />
      <meshStandardMaterial color={leaf.color} roughness={0.82} flatShading />
    </mesh>
  );
}

function Stem({ palette, height }: { palette: Palette; height: number }) {
  return (
    <mesh position={[0, height / 2, 0]} castShadow>
      <cylinderGeometry args={[0.075, 0.11, height, 6]} />
      <meshStandardMaterial color={palette.stem} roughness={0.9} flatShading />
    </mesh>
  );
}

function Cabbage({ palette, seed }: { palette: Palette; seed: number }) {
  const leaves = useMemo(() => makeRosette(palette, seed, 3, 0.3), [palette, seed]);

  return (
    <group>
      <Stem palette={palette} height={0.3} />
      {leaves.map((leaf, i) => <LeafBlob key={`leaf${i}`} leaf={leaf} />)}
      <mesh position={[0, 0.58, 0]} scale={[0.3, 0.3, 0.3]} castShadow>
        <sphereGeometry args={[1, 9, 7]} />
        <meshStandardMaterial color={palette.inner} roughness={0.78} flatShading />
      </mesh>
    </group>
  );
}

function Kale({ palette, seed }: { palette: Palette; seed: number }) {
  const leaves = useMemo(() => makeRosette(palette, seed + 4, 4, 0.34), [palette, seed]);

  return (
    <group>
      <Stem palette={palette} height={0.95} />
      <group position={[0, 0.42, 0]}>
        {leaves.map((leaf, i) => <LeafBlob key={`kale${i}`} leaf={leaf} />)}
      </group>
    </group>
  );
}

function Lettuce({ palette, seed }: { palette: Palette; seed: number }) {
  const leaves = useMemo(() => makeRosette(palette, seed + 9, 3, 0.5), [palette, seed]);

  return (
    <group>
      <Stem palette={palette} height={0.2} />
      <group scale={[1.15, 1, 1.15]}>
        {leaves.map((leaf, i) => <LeafBlob key={`lettuce${i}`} leaf={leaf} />)}
      </group>
      <mesh position={[0, 0.5, 0]} scale={[0.24, 0.2, 0.24]} castShadow>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={palette.inner} roughness={0.8} flatShading />
      </mesh>
    </group>
  );
}

function Broccoli({ palette, seed }: { palette: Palette; seed: number }) {
  const florets = useMemo(
    () =>
      Array.from({ length: 11 }, (_, i) => {
        const angle = i * 2.399 + rand(seed + i) * 0.5;
        const radius = 0.05 + rand(seed + i + 3) * 0.22;

        return {
          position: [
            Math.cos(angle) * radius,
            0.62 + rand(seed + i + 8) * 0.18,
            Math.sin(angle) * radius,
          ] as [number, number, number],
          size: 0.16 + rand(seed + i + 12) * 0.1,
        };
      }),
    [seed]
  );

  return (
    <group>
      <mesh position={[0, 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 0.64, 7]} />
        <meshStandardMaterial color={palette.stem} roughness={0.85} flatShading />
      </mesh>
      {florets.map((floret, i) => (
        <mesh key={`floret${i}`} position={floret.position} castShadow>
          <icosahedronGeometry args={[floret.size, 0]} />
          <meshStandardMaterial color={i % 3 === 0 ? palette.inner : palette.outer} roughness={0.9} flatShading />
        </mesh>
      ))}
    </group>
  );
}

export const Vegetable = memo(function Vegetable({
  position = [0, 0, 0],
  rotation = 0,
  scale = 1,
  variety = "repolho",
  seed = 1,
}: {
  position?: [number, number, number];
  rotation?: number;
  scale?: number;
  variety?: VegetableVariety;
  seed?: number;
}) {
  const group = useRef<Group>(null);
  const palette = PALETTES[variety];
  const phase = useMemo(() => (seed % 9) * 0.72, [seed]);

  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.9 + phase) * 0.026;
  });

  return (
    <group ref={group} position={position} rotation-y={rotation} scale={scale}>
      {variety === "repolho" && <Cabbage palette={palette} seed={seed} />}
      {variety === "couve" && <Kale palette={palette} seed={seed} />}
      {variety === "alface" && <Lettuce palette={palette} seed={seed} />}
      {variety === "brocolis" && <Broccoli palette={palette} seed={seed} />}
    </group>
  );
});
