import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export const createVehicleControls = ({
  camera,
  renderer,
  target,
  animator,
  onInteractionStart,
}) => {
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.maxPolarAngle = Math.PI;
  controls.minDistance = 1.35;
  controls.maxDistance = 22;
  controls.target.copy(target);
  controls.enablePan = true;
  controls.screenSpacePanning = true;

  controls.addEventListener("start", () => {
    onInteractionStart?.();
  });

  const presetDefinitions = {
    front: {
      position: new THREE.Vector3(0, 2.9, 8.6),
      target: new THREE.Vector3(0, 1.25, 0),
    },
    side: {
      position: new THREE.Vector3(8.25, 2.4, 0.8),
      target: new THREE.Vector3(0, 1.2, 0),
    },
    top: {
      position: new THREE.Vector3(0, 10.4, 0.01),
      target: new THREE.Vector3(0, 1.15, 0),
    },
    reset: {
      position: new THREE.Vector3(5.2, 2.4, 8.1),
      target: new THREE.Vector3(0, 1.2, 0),
    },
  };

  const transitionToPreset = (presetName) => {
    const preset = presetDefinitions[presetName];
    if (!preset) {
      return;
    }

    animator.animateVector3({
      vector: camera.position,
      to: preset.position,
      duration: 1100,
    });
    animator.animateVector3({
      vector: controls.target,
      to: preset.target,
      duration: 1100,
    });
  };

  return {
    controls,
    transitionToPreset,
    update: () => controls.update(),
  };
};
