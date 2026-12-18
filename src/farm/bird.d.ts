import type * as THREE from "three";

export interface BirdOptions {
  color?: number;
  bellyColor?: number;
  wingColor?: number;
  speed?: number;
}

export interface BirdInstance {
  object: THREE.Group;
  update(delta: number): void;
  dispose(): void;
}

export function createBird(three: typeof THREE, options?: BirdOptions): BirdInstance;
