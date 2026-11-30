"use client";
import * as THREE from "three";
import { useLayoutEffect, useRef } from "react";

export interface InstItem {
  p: [number, number, number];
  r: number;
  s: number | [number, number, number];
  c?: THREE.Color;
}

const Y = new THREE.Vector3(0, 1, 0);

/** InstancedMesh simples a partir de uma lista de posições/rotações/escalas/cores */
export function Inst({
  geometry,
  material,
  items,
  cast = false,
  receive = true,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: InstItem[];
  cast?: boolean;
  receive?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    items.forEach((it, i) => {
      q.setFromAxisAngle(Y, it.r);
      v.set(it.p[0], it.p[1], it.p[2]);
      if (typeof it.s === "number") sc.setScalar(it.s);
      else sc.set(it.s[0], it.s[1], it.s[2]);
      m.compose(v, q, sc);
      ref.current.setMatrixAt(i, m);
      if (it.c) ref.current.setColorAt(i, it.c);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [items]);
  if (items.length === 0) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[geometry, material, items.length]}
      castShadow={cast}
      receiveShadow={receive}
      frustumCulled={false}
    />
  );
}
