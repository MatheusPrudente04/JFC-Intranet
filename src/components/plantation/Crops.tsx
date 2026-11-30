"use client";
import * as THREE from "three";
import { useMemo } from "react";
import { PLOTS, mulberry32 } from "./layout";
import type { CropType, Plot } from "./layout";
import { cropGeo } from "./geo";
import { patch, noiseTexture } from "./materials";
import { Inst } from "./Inst";
import type { InstItem } from "./Inst";
import { fbm } from "./terrain";

const SWAY: Record<CropType, number> = {
  corn: 0.28,
  wheat: 0.75,
  tomato: 0.12,
  cabbage: 6,
  lettuce: 6,
  carrot: 6,
  pumpkin: 5,
  sunflower: 0.22,
};
const CAST: Record<CropType, boolean> = {
  corn: true,
  sunflower: true,
  tomato: true,
  wheat: false,
  cabbage: false,
  lettuce: false,
  carrot: false,
  pumpkin: false,
};

const matCache: Partial<Record<CropType, THREE.Material>> = {};
function cropMat(t: CropType) {
  return (matCache[t] ??= patch(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }),
    { sway: SWAY[t], snow: 0.6, intro: true },
  ));
}

function CropField({ plot, seed }: { plot: Plot; seed: number }) {
  const items = useMemo(() => {
    const rnd = mulberry32(seed);
    const rows = Math.floor((plot.z1 - plot.z0) / plot.rowGap);
    const cols = Math.floor((plot.x1 - plot.x0) / plot.gap);
    const out: InstItem[] = [];
    for (let i = 0; i < rows; i++) {
      const z = plot.z0 + (i + 0.5) * plot.rowGap;
      for (let j = 0; j < cols; j++) {
        if (rnd() < 0.025) continue;
        const x = plot.x0 + (j + 0.5) * plot.gap + (rnd() - 0.5) * plot.gap * 0.35;
        const b = 0.82 + rnd() * 0.3 + (fbm(x * 0.08, z * 0.08, 2) - 0.5) * 0.3;
        out.push({
          p: [x, plot.ridge * 0.9, z + (rnd() - 0.5) * 0.08],
          r: rnd() * Math.PI * 2,
          s: plot.smin + rnd() * (plot.smax - plot.smin),
          c: new THREE.Color(b * (0.95 + rnd() * 0.1), b, b * (0.9 + rnd() * 0.1)),
        });
      }
    }
    return out;
  }, [plot, seed]);
  return <Inst geometry={cropGeo(plot.type)} material={cropMat(plot.type)} items={items} cast={CAST[plot.type]} />;
}

function SoilBed({ plot }: { plot: Plot }) {
  const { geo, mat } = useMemo(() => {
    const w = plot.x1 - plot.x0 + 0.8;
    const d = plot.z1 - plot.z0 + 0.8;
    const segZ = Math.ceil(d / plot.rowGap) * 8;
    const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / 2), segZ);
    g.rotateX(-Math.PI / 2);
    g.translate((plot.x0 + plot.x1) / 2, 0, (plot.z0 + plot.z1) / 2);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const lo = new THREE.Color("#2c2015");
    const hi = new THREE.Color("#6a4d31");
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const u = (z - plot.z0) / plot.rowGap;
      let v = 0.5 - 0.5 * Math.cos(2 * Math.PI * u);
      const edge = Math.min(z - (plot.z0 - 0.4), plot.z1 + 0.4 - z, 0.5) / 0.5;
      v *= Math.max(0, Math.min(1, edge));
      const n = fbm(x * 0.8, z * 0.8, 2);
      pos.setY(i, 0.012 + plot.ridge * v + (n - 0.5) * 0.025);
      c.lerpColors(lo, hi, v * 0.85 + n * 0.25);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = patch(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: noiseTexture(w / 3, d / 3, 0.6, 0.35),
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      { snow: 0.5 },
    );
    return { geo: g, mat: m };
  }, [plot]);
  return <mesh geometry={geo} material={mat} receiveShadow />;
}

export function Crops() {
  return (
    <group>
      {PLOTS.map((p, i) => (
        <group key={i}>
          <SoilBed plot={p} />
          <CropField plot={p} seed={100 + i * 13} />
        </group>
      ))}
    </group>
  );
}
