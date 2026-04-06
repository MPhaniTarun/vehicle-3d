import * as THREE from "three";
import { pulseValue } from "./animations.js";

const OUTER_SHELL_HINTS = [
  "body",
  "door",
  "hood",
  "window",
  "glass",
  "windscreen",
  "windshield",
  "bumper",
  "fender",
  "mirror",
  "paint",
  "coloured",
  "exterior",
  "light_glass",
];

function isOuterShellLike(child, material) {
  const joined = `${child.name || ""} ${material.name || ""}`.toLowerCase();
  return OUTER_SHELL_HINTS.some((hint) => joined.includes(hint));
}

function cloneMaterialSet(material) {
  return Array.isArray(material) ? material.map((entry) => entry.clone()) : material.clone();
}

function mapMaterials(material, mapper) {
  return Array.isArray(material) ? material.map(mapper) : mapper(material);
}

export class HologramController {
  constructor(vehicleScene) {
    this.vehicleScene = vehicleScene;
    this.scene = vehicleScene.getScene();
    this.model = null;
    this.enabled = false;
    this.originalBackground = null;
    this.originalFog = null;
    this.originalMaterials = new Map();
    this.meshEntries = [];
    this.overlays = [];
    this.grid = new THREE.GridHelper(30, 30, "#f2f2f2", "#262626");
    this.grid.visible = false;
    this.grid.position.y = -0.02;
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.18;
    this.scene.add(this.grid);
  }

  bind(model) {
    this.model = model;
    this.originalBackground = this.scene.background?.clone?.() ?? null;
    this.originalFog = this.scene.fog
      ? new THREE.FogExp2(this.scene.fog.color.clone(), this.scene.fog.density)
      : null;

    model.traverse((child) => {
      if (!child.isMesh) {
        return;
      }

      this.originalMaterials.set(child.uuid, child.material);
      this.meshEntries.push({ child });

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(child.geometry, 18),
        new THREE.LineBasicMaterial({
          color: "#f5f5f5",
          transparent: true,
          opacity: 0.22,
        }),
      );

      edges.visible = false;
      child.add(edges);
      this.overlays.push(edges);
    });
  }

  setEnabled(enabled) {
    if (!this.model || this.enabled === enabled) {
      return;
    }

    this.enabled = enabled;
    document.body.classList.toggle("hologram-mode", enabled);
    this.grid.visible = enabled;

    if (enabled) {
      this.scene.background = new THREE.Color("#0c0c0d");
      this.scene.fog = new THREE.FogExp2("#111214", 0.016);

      this.meshEntries.forEach(({ child }) => {
        child.material = mapMaterials(cloneMaterialSet(this.originalMaterials.get(child.uuid)), (material) => {
          const joined = `${child.name || ""} ${material.name || ""}`.toLowerCase();
          const isGlassLike = joined.includes("glass") || joined.includes("window");
          const isOuterShell = isOuterShellLike(child, material);

          if (material.color) {
            material.color = new THREE.Color(isGlassLike ? "#fafafa" : "#e6e6e6");
          }

          if (material.emissive) {
            material.emissive = new THREE.Color("#ffffff");
          }

          material.userData.hologramBaseEmissive = isGlassLike ? 0.04 : isOuterShell ? 0.08 : 0.16;
          material.emissiveIntensity = material.userData.hologramBaseEmissive;
          material.transparent = true;
          material.opacity = isGlassLike ? 0.04 : isOuterShell ? 0.08 : 0.22;
          material.depthWrite = false;
          material.roughness = typeof material.roughness === "number" ? 0.4 : material.roughness;
          material.metalness = typeof material.metalness === "number" ? 0.08 : material.metalness;
          material.envMapIntensity = 0;
          return material;
        });
      });

      this.overlays.forEach((overlay) => {
        overlay.visible = true;
      });
      return;
    }

    this.meshEntries.forEach(({ child }) => {
      child.material = this.originalMaterials.get(child.uuid);
    });

    this.overlays.forEach((overlay) => {
      overlay.visible = false;
    });

    this.scene.background = this.originalBackground?.clone?.() ?? null;
    this.scene.fog = this.originalFog
      ? new THREE.FogExp2(this.originalFog.color.clone(), this.originalFog.density)
      : null;
  }

  update(_delta, elapsedTime) {
    if (!this.enabled || !this.model) {
      return;
    }

    const pulse = pulseValue(elapsedTime, 1.4, 0.92, 1.02);
    this.grid.material.opacity = 0.04 + pulse * 0.025;

    this.meshEntries.forEach(({ child }) => {
      child.material = mapMaterials(child.material, (material) => {
        const joined = `${child.name || ""} ${material.name || ""}`.toLowerCase();
        const isGlassLike = joined.includes("glass") || joined.includes("window");
        const isOuterShell = isOuterShellLike(child, material);

        if (material.emissive) {
          material.emissiveIntensity = (material.userData.hologramBaseEmissive || 0.32) * pulse;
        }

        material.opacity = isGlassLike ? 0.03 + pulse * 0.02 : isOuterShell ? 0.06 + pulse * 0.03 : 0.18 + pulse * 0.05;
        return material;
      });
    });

    this.overlays.forEach((overlay) => {
      overlay.material.opacity = 0.16 + pulse * 0.08;
    });
  }
}
