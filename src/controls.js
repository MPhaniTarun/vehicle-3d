import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const PRESET_OFFSETS = {
  default: [5.5, 2.1, 7.5],
  front: [0, 1.8, 8.5],
  side: [8.5, 1.7, 0],
  top: [0.01, 8.5, 0.01],
};

function animateCamera(camera, controls, target, position, duration = 900) {
  const startTime = performance.now();
  const fromPosition = camera.position.clone();
  const fromTarget = controls.target.clone();

  function tick(now) {
    const alpha = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - alpha, 3);

    camera.position.lerpVectors(fromPosition, position, eased);
    controls.target.lerpVectors(fromTarget, target, eased);
    controls.update();

    if (alpha < 1) {
      requestAnimationFrame(tick);
    }
  }

  requestAnimationFrame(tick);
}

export function createControls(camera, domElement) {
  const controls = new OrbitControls(camera, domElement);

  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 0.7;
  controls.maxDistance = 18;
  controls.zoomSpeed = 1.2;
  controls.panSpeed = 0.9;
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI;
  controls.target.set(0, 1.1, 0);
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0.75;

  return controls;
}

export function moveToView(camera, controls, viewName = "default") {
  const [x, y, z] = PRESET_OFFSETS[viewName] || PRESET_OFFSETS.default;

  animateCamera(camera, controls, controls.target.clone(), camera.position.clone().set(x, y, z));
}
