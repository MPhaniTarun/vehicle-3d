import { Camera } from "@mediapipe/camera_utils";
import { Hands } from "@mediapipe/hands";
import {
  classifyStaticGesture,
  distance2D,
  handCenter,
  isPinched,
  normalizeSignedDelta,
} from "./utils/gestureMath.js";

const HOLD_DURATION_MS = 900;
const COOLDOWN_MS = 1000;
const ROTATION_DEADZONE = 0.02;
const EXPLODE_DEADZONE = 0.016;

export const createGestureController = ({
  videoElement,
  logger,
  onAction,
  onStatePatch,
}) => {
  const holdTimers = new Map();
  const cooldowns = new Map();
  const activeGestures = new Set();
  let previousPinchState = { left: false, right: false };
  let previousHandDistance = null;
  let gestureEnabled = false;
  let smoothedPalmX = 0.5;

  const now = () => performance.now();

  const onCooldown = (key) => {
    const nextAvailable = cooldowns.get(key) ?? 0;
    if (now() < nextAvailable) {
      return true;
    }
    cooldowns.set(key, now() + COOLDOWN_MS);
    return false;
  };

  const trigger = (gestureName, actionName) => {
    if (onCooldown(actionName)) {
      return;
    }
    onStatePatch({
      detectedGesture: gestureName,
      gestureAction: actionName,
    });
    logger.info(`Gesture triggered ${actionName} via ${gestureName}.`);
    onAction(actionName);
  };

  const triggerOncePerHold = (holdKey, gestureName, actionName) => {
    if (activeGestures.has(holdKey)) {
      return;
    }
    activeGestures.add(holdKey);
    trigger(gestureName, actionName);
  };

  const updateHold = (key, active, callback) => {
    if (active) {
      if (!holdTimers.has(key)) {
        holdTimers.set(key, now());
      }
      if (now() - holdTimers.get(key) > HOLD_DURATION_MS) {
        callback();
        holdTimers.delete(key);
      }
      return;
    }

    holdTimers.delete(key);
    activeGestures.delete(key);
  };

  const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.75,
    minTrackingConfidence: 0.65,
  });

  hands.onResults((results) => {
    const landmarksList = results.multiHandLandmarks ?? [];
    const handednessList = results.multiHandedness ?? [];

    if (!landmarksList.length) {
      onStatePatch({
        detectedGesture: "No gesture",
        gestureAction: gestureEnabled ? "Awaiting hand input" : "Gesture control disabled",
      });
      previousPinchState = { left: false, right: false };
      previousHandDistance = null;
      activeGestures.clear();
      return;
    }

    const handsWithMeta = landmarksList.map((landmarks, index) => ({
      landmarks,
      label: handednessList[index]?.label?.toLowerCase() ?? `hand-${index}`,
      gesture: classifyStaticGesture(landmarks),
      center: handCenter(landmarks),
    }));

    const openPalm = handsWithMeta.some((entry) => entry.gesture === "Open palm");
    const fist = handsWithMeta.some((entry) => entry.gesture === "Fist");

    updateHold("enable", openPalm, () => {
      if (gestureEnabled) {
        return;
      }
      gestureEnabled = true;
      onStatePatch({
        gestureControl: true,
        gestureAction: "Gesture control activated",
      });
      logger.info("Gesture control activated.");
    });

    updateHold("disable", fist, () => {
      if (!gestureEnabled) {
        return;
      }
      gestureEnabled = false;
      onStatePatch({
        gestureControl: false,
        gestureAction: "Gesture control paused",
      });
      logger.info("Gesture control deactivated.");
    });

    const summaryGesture = handsWithMeta.map((entry) => entry.gesture).join(" + ");
    onStatePatch({ detectedGesture: summaryGesture });

    if (!gestureEnabled) {
      return;
    }

    for (const entry of handsWithMeta) {
      const pinch = isPinched(entry.landmarks[4], entry.landmarks[8]);

      if (entry.label.includes("right") && previousPinchState.right && !pinch) {
        trigger("Right pinch release", "toggleBrake");
      }
      if (entry.label.includes("left") && previousPinchState.left && !pinch) {
        trigger("Left pinch release", "toggleHeadlight");
      }

      if (entry.label.includes("right")) {
        previousPinchState.right = pinch;
      }
      if (entry.label.includes("left")) {
        previousPinchState.left = pinch;
      }

      if (entry.gesture === "V gesture") {
        triggerOncePerHold("vGesture", "V gesture", "toggleHologram");
      } else {
        activeGestures.delete("vGesture");
      }

      updateHold("thumbsUp", entry.gesture === "Thumbs up", () => trigger("Thumbs up hold", "resetView"));
    }

    if (handsWithMeta.length === 1 && handsWithMeta[0].gesture === "Open palm") {
      smoothedPalmX = smoothedPalmX * 0.82 + handsWithMeta[0].center.x * 0.18;
      const delta = normalizeSignedDelta(smoothedPalmX, 0.5, 0.18);
      if (Math.abs(delta) > ROTATION_DEADZONE) {
        onAction("gestureRotate", { amount: delta });
        onStatePatch({ gestureAction: "Rotating vehicle" });
      }
    } else {
      smoothedPalmX = 0.5;
    }

    if (handsWithMeta.length === 2) {
      const handDistance = distance2D(handsWithMeta[0].center, handsWithMeta[1].center);
      if (previousHandDistance !== null) {
        const delta = handDistance - previousHandDistance;
        if (Math.abs(delta) > EXPLODE_DEADZONE) {
          onAction("gestureExplode", { delta });
          onStatePatch({
            gestureAction: delta > 0 ? "Increasing exploded view" : "Assembling vehicle",
          });
        }
      }
      previousHandDistance = handDistance;
    } else {
      previousHandDistance = null;
    }
  });

  const camera = new Camera(videoElement, {
    onFrame: async () => {
      await hands.send({ image: videoElement });
    },
    width: 320,
    height: 180,
  });

  return {
    async start() {
      try {
        await camera.start();
        logger.info("Webcam gesture tracking ready.");
      } catch (error) {
        logger.warn(`Gesture tracking unavailable: ${error.message}`);
        onStatePatch({
          gestureAction: "Camera permission required",
        });
      }
    },
  };
};
