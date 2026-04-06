import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyStaticGesture,
  distance2D,
  isPinched,
  normalizeSignedDelta,
} from "../src/utils/gestureMath.js";

test("distance2D returns Euclidean distance", () => {
  assert.equal(distance2D({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
});

test("isPinched respects threshold", () => {
  assert.equal(isPinched({ x: 0, y: 0 }, { x: 0.02, y: 0.02 }, 0.05), true);
  assert.equal(isPinched({ x: 0, y: 0 }, { x: 0.2, y: 0.2 }, 0.05), false);
});

test("normalizeSignedDelta preserves sign and gain", () => {
  assert.equal(normalizeSignedDelta(0.8, 0.5, 2), 0.6000000000000001);
});

test("classifyStaticGesture detects V gesture", () => {
  const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  landmarks[0] = { x: 0.5, y: 0.8, z: 0 };
  landmarks[8] = { x: 0.42, y: 0.2, z: 0 };
  landmarks[6] = { x: 0.42, y: 0.4, z: 0 };
  landmarks[12] = { x: 0.58, y: 0.2, z: 0 };
  landmarks[10] = { x: 0.58, y: 0.4, z: 0 };
  landmarks[16] = { x: 0.62, y: 0.9, z: 0 };
  landmarks[14] = { x: 0.62, y: 0.7, z: 0 };
  landmarks[20] = { x: 0.68, y: 0.9, z: 0 };
  landmarks[18] = { x: 0.68, y: 0.7, z: 0 };
  assert.equal(classifyStaticGesture(landmarks), "V gesture");
});
