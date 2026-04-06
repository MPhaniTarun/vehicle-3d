export const distance2D = (pointA, pointB) =>
  Math.hypot(pointA.x - pointB.x, pointA.y - pointB.y);

export const midpoint = (pointA, pointB) => ({
  x: (pointA.x + pointB.x) * 0.5,
  y: (pointA.y + pointB.y) * 0.5,
  z: ((pointA.z ?? 0) + (pointB.z ?? 0)) * 0.5,
});

export const isPinched = (thumbTip, indexTip, threshold = 0.06) =>
  distance2D(thumbTip, indexTip) < threshold;

export const handCenter = (landmarks) =>
  midpoint(landmarks[0], midpoint(landmarks[5], landmarks[17]));

export const fingerExtended = (tip, pip, wrist, tolerance = 0.02) =>
  tip.y < pip.y && tip.y < wrist.y + tolerance;

export const classifyStaticGesture = (landmarks) => {
  const wrist = landmarks[0];
  const indexExtended = fingerExtended(landmarks[8], landmarks[6], wrist);
  const middleExtended = fingerExtended(landmarks[12], landmarks[10], wrist);
  const ringExtended = fingerExtended(landmarks[16], landmarks[14], wrist);
  const pinkyExtended = fingerExtended(landmarks[20], landmarks[18], wrist);
  const thumbExtended = landmarks[4].x > landmarks[3].x;

  if (indexExtended && middleExtended && !ringExtended && !pinkyExtended) {
    return "V gesture";
  }

  if (
    indexExtended &&
    middleExtended &&
    ringExtended &&
    pinkyExtended &&
    Math.abs(landmarks[4].x - wrist.x) > 0.08
  ) {
    return "Open palm";
  }

  if (!indexExtended && !middleExtended && !ringExtended && !pinkyExtended) {
    if (thumbExtended) {
      return "Thumbs up";
    }
    return "Fist";
  }

  return "Tracking";
};

export const normalizeSignedDelta = (nextValue, previousValue, gain = 1) =>
  (nextValue - previousValue) * gain;
