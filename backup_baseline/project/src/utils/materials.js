import * as THREE from "three";

const cloneMaterialList = (material) => {
  const list = Array.isArray(material) ? material : [material];
  return list.map((entry) => (entry ? entry.clone() : entry));
};

export const snapshotMaterials = (root) => {
  const snapshots = new Map();

  root.traverse((node) => {
    if (!node.isMesh || !node.material) {
      return;
    }

    snapshots.set(node.uuid, {
      material: cloneMaterialList(node.material),
      transparent: node.material.transparent,
      opacity: node.material.opacity,
      renderOrder: node.renderOrder,
    });
  });

  return snapshots;
};

export const restoreMaterials = (root, snapshots) => {
  root.traverse((node) => {
    if (!node.isMesh || !snapshots.has(node.uuid)) {
      return;
    }

    const snapshot = snapshots.get(node.uuid);
    node.material = Array.isArray(node.material)
      ? snapshot.material.map((material) => material.clone())
      : snapshot.material[0].clone();
    node.renderOrder = snapshot.renderOrder;
  });
};

export const setMaterialEmissive = (material, color, intensity) => {
  if (!material || !("emissive" in material)) {
    return;
  }

  material.emissive = new THREE.Color(color);
  material.emissiveIntensity = intensity;
  material.needsUpdate = true;
};
