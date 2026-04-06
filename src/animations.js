import * as THREE from "three";

export function dampValue(current, target, smoothing, delta) {
  return THREE.MathUtils.damp(current, target, smoothing, delta);
}

export function pulseValue(time, speed = 2, min = 0.72, max = 1) {
  const alpha = (Math.sin(time * speed) + 1) * 0.5;
  return THREE.MathUtils.lerp(min, max, alpha);
}

export function flickerValue(time, base = 1, amplitude = 0.03) {
  return base + Math.sin(time * 17.3) * amplitude + Math.sin(time * 31.7) * amplitude * 0.5;
}

export function worldOffsetForParent(parent, worldPosition) {
  return parent.worldToLocal(worldPosition.clone());
}
