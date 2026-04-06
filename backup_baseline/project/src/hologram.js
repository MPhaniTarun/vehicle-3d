import * as THREE from "three";
import { restoreMaterials, setMaterialEmissive, snapshotMaterials } from "./utils/materials.js";

export const createHologramController = ({ logger }) => {
  let materialSnapshot = null;
  let edgeLines = [];

  const applyHologram = (root, scene) => {
    if (!root) {
      return;
    }

    if (!materialSnapshot) {
      materialSnapshot = snapshotMaterials(root);
    }

    root.traverse((node) => {
      if (!node.isMesh || !node.material) {
        return;
      }

      const materialList = Array.isArray(node.material) ? node.material : [node.material];
      const name = node.name.toLowerCase();
      const shellLike =
        name.includes("body") ||
        name.includes("shell") ||
        name.includes("door") ||
        name.includes("hood") ||
        name.includes("window") ||
        name.includes("glass");

      materialList.forEach((material) => {
        material.color = new THREE.Color(shellLike ? "#e9e7df" : "#ffffff");
        material.transparent = true;
        material.opacity = shellLike ? 0.11 : 0.27;
        material.roughness = 0.16;
        material.metalness = 0.06;
        setMaterialEmissive(material, "#ffffff", shellLike ? 0.1 : 0.16);
      });
    });

    if (!edgeLines.length) {
      root.traverse((node) => {
        if (!node.isMesh || !node.geometry) {
          return;
        }
        const edges = new THREE.EdgesGeometry(node.geometry, 24);
        const lineMaterial = new THREE.LineBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.16,
        });
        const lines = new THREE.LineSegments(edges, lineMaterial);
        lines.name = `edge-overlay-${node.name || node.uuid}`;
        node.add(lines);
        edgeLines.push({ parent: node, lines });
      });
    }
    logger.info("Hologram mode enabled.");
  };

  const disableHologram = (root, scene) => {
    if (!root || !materialSnapshot) {
      return;
    }

    restoreMaterials(root, materialSnapshot);
    edgeLines.forEach(({ parent, lines }) => parent.remove(lines));
    edgeLines = [];
    logger.info("Hologram mode disabled.");
  };

  return {
    enable: applyHologram,
    disable: disableHologram,
  };
};
