import * as THREE from 'three';

/**
 * Creates a soft, realistic studio sculptural skin material for the CC0 mannequin.
 * Uses MeshPhysicalMaterial with subtle warm sheen and low clearcoat to produce
 * natural highlights on the midriff, knees, and thighs beneath sheer stockings.
 */
export function createSkinMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfc0aa'),
    roughness: 0.52,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color('#f4d8c4'),
    clearcoat: 0.08,
    clearcoatRoughness: 0.55,
  });
}
