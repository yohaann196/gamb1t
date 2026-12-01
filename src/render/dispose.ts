import * as THREE from 'three';

/** Free GPU resources of a scene, skipping shared/cached geometries and materials. */
export function disposeScene(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
    if (m.geometry && !m.geometry.userData.cached) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      if (mat.userData?.cached) continue;
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && !(v as THREE.DataTexture).isDataTexture) v.dispose();
      mat.dispose();
    }
  });
}
