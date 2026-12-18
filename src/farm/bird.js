/** Lightweight low-poly bird for Three.js. Supply your own THREE instance. */
export function createBird(THREE, options = {}) {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: options.color ?? 0x397b88, roughness: 0.88, flatShading: true });
  const lightMat = new THREE.MeshStandardMaterial({ color: options.bellyColor ?? 0xc6ddd0, roughness: 1, flatShading: true });
  const wingMat = new THREE.MeshStandardMaterial({ color: options.wingColor ?? 0x245866, roughness: 0.9, flatShading: true });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xe5ad59, roughness: 0.9, flatShading: true });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x10252b, roughness: 0.4 });
  const geometries = [];
  function mesh(geo, mat, parent, pos, scale, rotation) {
    geometries.push(geo); const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(...pos); if (scale) m.scale.set(...scale); if (rotation) m.rotation.set(...rotation);
    parent.add(m); return m;
  }
  // Forward is +Z; X is the wingspan, Y is up.
  mesh(new THREE.IcosahedronGeometry(1, 1), bodyMat, root, [0,0,0], [.48,.43,.75]);
  mesh(new THREE.IcosahedronGeometry(1, 1), lightMat, root, [0,-.13,.19], [.39,.32,.54]);
  mesh(new THREE.IcosahedronGeometry(1, 1), bodyMat, root, [0,.17,.65], [.34,.34,.35]);
  mesh(new THREE.ConeGeometry(.16,.38,4), beakMat, root, [0,.12,1.04], [1,1,1], [Math.PI/2,Math.PI/4,0]);
  for (const side of [-1,1]) {
    mesh(new THREE.SphereGeometry(.045,6,4), eyeMat, root, [side*.265,.25,.83]);
    const pivot = new THREE.Group(); pivot.position.set(side*.34,.18,.04); root.add(pivot);
    // Broad base and a tapered outer feather form a readable silhouette.
    mesh(new THREE.IcosahedronGeometry(1,0), wingMat, pivot, [side*.42,0,-.04], [.58,.12,.43], [0,side*.13,side*.04]);
    mesh(new THREE.IcosahedronGeometry(1,0), bodyMat, pivot, [side*.91,-.01,-.15], [.48,.065,.24], [0,side*.22,0]);
    if (side === -1) root.userData.leftWing = pivot; else root.userData.rightWing = pivot;
  }
  for (let i=-1; i<=1; i++) mesh(new THREE.IcosahedronGeometry(1,0), wingMat, root, [i*.13,-.02,-.76], [.12,.055,.46], [0,i*.22,0]);
  const materials = [bodyMat,lightMat,wingMat,beakMat,eyeMat];
  let elapsed = 0;
  return {
    object: root,
    update(delta) {
      elapsed += Math.min(Math.max(delta, 0), .1) * (options.speed ?? 1);
      const flap = Math.sin(elapsed * 8.5) * .52 + .12;
      root.userData.leftWing.rotation.z = -flap;
      root.userData.rightWing.rotation.z = flap;
      root.position.y = Math.sin(elapsed * 4.25) * .035;
    },
    dispose() { geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); root.removeFromParent(); }
  };
}
