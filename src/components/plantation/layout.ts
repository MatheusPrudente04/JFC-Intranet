export type CropType =
  | "corn"
  | "wheat"
  | "tomato"
  | "cabbage"
  | "lettuce"
  | "sunflower"
  | "pumpkin"
  | "carrot";

export interface Plot {
  type: CropType;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** distância entre fileiras (eixo Z) */
  rowGap: number;
  /** distância entre plantas na fileira (eixo X) */
  gap: number;
  /** altura do camalhão */
  ridge: number;
  smin: number;
  smax: number;
}

export const PLOTS: Plot[] = [
  { type: "corn", x0: -46, x1: -8, z0: -22, z1: -5, rowGap: 0.9, gap: 0.55, ridge: 0.16, smin: 0.85, smax: 1.2 },
  { type: "wheat", x0: 8, x1: 46, z0: -22, z1: -5, rowGap: 0.55, gap: 0.55, ridge: 0.05, smin: 0.85, smax: 1.15 },
  { type: "tomato", x0: -46, x1: -8, z0: -1.5, z1: 3.5, rowGap: 1.25, gap: 0.6, ridge: 0.18, smin: 0.9, smax: 1.1 },
  { type: "cabbage", x0: -46, x1: -8, z0: 4, z1: 9.5, rowGap: 0.8, gap: 0.75, ridge: 0.12, smin: 0.85, smax: 1.15 },
  { type: "lettuce", x0: -46, x1: -8, z0: 10.5, z1: 16, rowGap: 0.55, gap: 0.4, ridge: 0.08, smin: 0.85, smax: 1.15 },
  { type: "sunflower", x0: 8, x1: 46, z0: -1.5, z1: 2, rowGap: 1.17, gap: 0.7, ridge: 0.14, smin: 0.9, smax: 1.15 },
  { type: "pumpkin", x0: 8, x1: 46, z0: 3, z1: 9.5, rowGap: 2.16, gap: 1.6, ridge: 0.2, smin: 0.8, smax: 1.3 },
  { type: "carrot", x0: 8, x1: 46, z0: 10.5, z1: 16, rowGap: 0.46, gap: 0.3, ridge: 0.1, smin: 0.85, smax: 1.15 },
];

/** Região plana da fazenda (retângulo) */
export const FARM = { x: 62, zMin: -42, zMax: 52 };

export const POND = { x: -34, z: 37, rx: 11, rz: 7.5 };
export const PASTURE = { x0: 12, x1: 58, z0: 30, z1: 56 };
export const BARN = { x: -30, z: -37 };
export const HOUSE = { x: 4, z: -37 };
export const WINDMILL = { x: 30, z: -30 };
export const COOP = { x: 16, z: -30 };
export const SHELTER = { x: 51, z: 38 };

/** Trajetória fechada do trator pelas estradas de terra */
export const LOOP: [number, number][] = [
  [-52, -3.2],
  [-26, -3.2],
  [0, -3.2],
  [26, -3.2],
  [52, -3.2],
  [60, 6],
  [52, 21],
  [26, 24],
  [0, 24],
  [-26, 24],
  [-52, 21],
  [-60, 6],
];

export function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
