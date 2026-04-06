import { Hands } from "@mediapipe/hands";
import { Camera } from "@mediapipe/camera_utils";

const LANDMARKS = {
  wrist: 0,
  thumbTip: 4,
  thumbIp: 3,
  indexMcp: 5,
  indexPip: 6,
  indexTip: 8,
  middleMcp: 9,
  middlePip: 10,
  middleTip: 12,
  ringPip: 14,
  ringTip: 16,
  pinkyPip: 18,
  pinkyTip: 20,
};

const distance = (a, b) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z || 0) - (b.z || 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const getPalmCenter = (landmarks) => {
  const wrist = landmarks[LANDMARKS.wrist];
  const indexBase = landmarks[LANDMARKS.indexMcp];
  const middleBase = landmarks[LANDMARKS.middleMcp];
  return {
    x: (wrist.x + indexBase.x + middleBase.x) / 3,
    y: (wrist.y + indexBase.y + middleBase.y) / 3,
  };
};

const isFingerExtended = (landmarks, tipIndex, pipIndex, mcpIndex = null) => {
  const tip = landmarks[tipIndex];
  const pip = landmarks[pipIndex];
  const mcp = mcpIndex !== null ? landmarks[mcpIndex] : null;
  return mcp ? tip.y < pip.y && pip.y < mcp.y : tip.y < pip.y;
};

const getFingerStates = (landmarks) => ({
  index: isFingerExtended(landmarks, LANDMARKS.indexTip, LANDMARKS.indexPip, LANDMARKS.indexMcp),
  middle: isFingerExtended(landmarks, LANDMARKS.middleTip, LANDMARKS.middlePip, LANDMARKS.middleMcp),
  ring: isFingerExtended(landmarks, LANDMARKS.ringTip, LANDMARKS.ringPip, LANDMARKS.middleMcp),
  pinky: isFingerExtended(landmarks, LANDMARKS.pinkyTip, LANDMARKS.pinkyPip, LANDMARKS.middleMcp),
});

const detectPinch = (landmarks) =>
  distance(landmarks[LANDMARKS.thumbTip], landmarks[LANDMARKS.indexTip]) < 0.045;

const detectOpenPalm = (fingers) => fingers.index && fingers.middle && fingers.ring && fingers.pinky;
const detectFist = (fingers, pinched) =>
  !pinched && !fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky;
const detectVGesture = (fingers) => fingers.index && fingers.middle && !fingers.ring && !fingers.pinky;

const detectThumbsUp = (landmarks, fingers) => {
  const thumbTip = landmarks[LANDMARKS.thumbTip];
  const thumbIp = landmarks[LANDMARKS.thumbIp];
  return thumbTip.y < thumbIp.y && !fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky;
};

const getHandednessInfo = (handedness, landmarks) => {
  const label = handedness?.label || "";
  if (label === "Left" || label === "Right") {
    return label.toLowerCase();
  }

  return getPalmCenter(landmarks).x < 0.5 ? "left" : "right";
};

export const createGestureController = ({
  videoElement,
  onAction,
  getExplodeLevel,
  onStatePatch,
}) => {
  const state = {
    controlMode: false,
    currentGesture: "No hand detected",
    currentAction: "Waiting for control activation",
    cooldowns: new Map(),
    handStates: {
      left: {
        pinched: false,
        palmX: null,
        openPalmHeldAt: null,
        fistHeldAt: null,
        vHeldAt: null,
        vTriggered: false,
        thumbsUpHeldAt: null,
        thumbsUpTriggered: false,
      },
      right: {
        pinched: false,
        palmX: null,
        openPalmHeldAt: null,
        fistHeldAt: null,
        vHeldAt: null,
        vTriggered: false,
        thumbsUpHeldAt: null,
        thumbsUpTriggered: false,
      },
    },
    twoHandState: {
      distance: null,
      gestureActive: false,
    },
  };

  const emitStatus = () => {
    onStatePatch({
      gestureControl: state.controlMode,
      detectedGesture: state.currentGesture,
      gestureAction: state.currentAction,
    });
  };

  const canTrigger = (name, now) => (state.cooldowns.get(name) || 0) <= now;

  const setCooldown = (name, now, duration = 1000) => {
    state.cooldowns.set(name, now + duration);
  };

  const setAction = (message) => {
    state.currentAction = message;
    emitStatus();
  };

  const setControlMode = (enabled, message) => {
    if (state.controlMode === enabled) {
      return;
    }

    state.controlMode = enabled;
    state.currentAction = message;
    emitStatus();
  };

  const processControlMode = (hand, handState, now) => {
    if (hand.openPalm) {
      handState.openPalmHeldAt ??= now;
      if (!state.controlMode && now - handState.openPalmHeldAt > 900) {
        setControlMode(true, "Gesture control activated");
      }
    } else {
      handState.openPalmHeldAt = null;
    }

    if (hand.fist) {
      handState.fistHeldAt ??= now;
      if (state.controlMode && now - handState.fistHeldAt > 900) {
        setControlMode(false, "Gesture control deactivated");
      }
    } else {
      handState.fistHeldAt = null;
    }
  };

  const processPinch = (hand, handState, now) => {
    if (hand.pinch && !handState.pinched) {
      handState.pinched = true;
      return;
    }

    if (!hand.pinch && handState.pinched) {
      handState.pinched = false;
      const actionName = hand.handedness === "right" ? "toggle-brake" : "toggle-headlight";
      if (!canTrigger(actionName, now)) {
        return;
      }

      setCooldown(actionName, now);
      if (hand.handedness === "right") {
        onAction("toggleBrake");
        setAction("Brake light gesture triggered");
      } else {
        onAction("toggleHeadlight");
        setAction("Headlight gesture triggered");
      }
    }
  };

  const processVGesture = (hand, handState, now) => {
    if (!hand.vGesture) {
      handState.vHeldAt = null;
      handState.vTriggered = false;
      return;
    }

    handState.vHeldAt ??= now;
    if (!handState.vTriggered && now - handState.vHeldAt > 300 && canTrigger("toggle-hologram", now)) {
      handState.vTriggered = true;
      setCooldown("toggle-hologram", now, 1200);
      onAction("toggleHologram");
      setAction("Hologram mode toggled");
    }
  };

  const processThumbsUp = (hand, handState, now) => {
    if (!hand.thumbsUp) {
      handState.thumbsUpHeldAt = null;
      handState.thumbsUpTriggered = false;
      return;
    }

    handState.thumbsUpHeldAt ??= now;
    if (!handState.thumbsUpTriggered && now - handState.thumbsUpHeldAt > 900 && canTrigger("reset-view", now)) {
      handState.thumbsUpTriggered = true;
      setCooldown("reset-view", now, 1400);
      onAction("resetView");
      setAction("View reset by thumbs-up");
    }
  };

  const processPalmRotation = (hand, handState) => {
    if (!hand.openPalm) {
      handState.palmX = hand.palmCenter.x;
      return;
    }

    if (state.twoHandState.gestureActive) {
      handState.palmX = hand.palmCenter.x;
      return;
    }

    if (handState.palmX !== null) {
      const delta = hand.palmCenter.x - handState.palmX;
      if (Math.abs(delta) > 0.003) {
        onAction("gestureRotate", { amount: delta * 4.2 });
      }
    }

    handState.palmX = hand.palmCenter.x;
  };

  const processTwoHandExplode = (hands) => {
    if (!state.controlMode || hands.length < 2) {
      state.twoHandState.distance = null;
      state.twoHandState.gestureActive = false;
      return;
    }

    const centers = hands.map((hand) => hand.palmCenter);
    const currentDistance = distance(centers[0], centers[1]);
    const previousDistance = state.twoHandState.distance;
    state.twoHandState.distance = currentDistance;
    state.twoHandState.gestureActive = true;

    if (previousDistance === null) {
      return;
    }

    const delta = currentDistance - previousDistance;
    if (Math.abs(delta) < 0.0025) {
      return;
    }

    const nextLevel = clamp(getExplodeLevel?.() ?? 0, 0, 1);
    onAction("gestureExplodeLevel", { level: clamp(nextLevel + delta * 5.5, 0, 1) });
    setAction(delta > 0 ? "Explode gesture in progress" : "Assemble gesture in progress");
  };

  const hands = new Hands({
    locateFile: (file) => `/mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.65,
  });

  hands.onResults((results) => {
    const now = performance.now();
    const landmarksList = results.multiHandLandmarks || [];
    const handednessList = results.multiHandedness || [];

    if (landmarksList.length === 0) {
      state.currentGesture = "No hand detected";
      state.twoHandState.distance = null;
      state.twoHandState.gestureActive = false;
      Object.values(state.handStates).forEach((handState) => {
        handState.palmX = null;
        handState.pinched = false;
        handState.openPalmHeldAt = null;
        handState.fistHeldAt = null;
        handState.vHeldAt = null;
        handState.vTriggered = false;
        handState.thumbsUpHeldAt = null;
        handState.thumbsUpTriggered = false;
      });
      emitStatus();
      return;
    }

    const processedHands = landmarksList.map((landmarks, index) => {
      const fingers = getFingerStates(landmarks);
      const pinch = detectPinch(landmarks);
      const openPalm = detectOpenPalm(fingers);
      const fist = detectFist(fingers, pinch);
      const vGesture = detectVGesture(fingers);
      const thumbsUp = detectThumbsUp(landmarks, fingers);
      const handedness = getHandednessInfo(handednessList[index], landmarks);
      const palmCenter = getPalmCenter(landmarks);

      return {
        landmarks,
        handedness,
        fingers,
        pinch,
        openPalm,
        fist,
        vGesture,
        thumbsUp,
        palmCenter,
      };
    });

    processedHands.forEach((hand) => {
      const handState = state.handStates[hand.handedness];
      processControlMode(hand, handState, now);

      if (!state.controlMode) {
        handState.pinched = hand.pinch;
        handState.palmX = hand.palmCenter.x;
        return;
      }

      processPinch(hand, handState, now);
      processVGesture(hand, handState, now);
      processThumbsUp(hand, handState, now);
      processPalmRotation(hand, handState);
    });

    processTwoHandExplode(processedHands);

    state.currentGesture = processedHands
      .map((hand) => {
        if (hand.openPalm) return `${hand.handedness} open palm`;
        if (hand.pinch) return `${hand.handedness} pinch`;
        if (hand.vGesture) return `${hand.handedness} V gesture`;
        if (hand.thumbsUp) return `${hand.handedness} thumbs up`;
        if (hand.fist) return `${hand.handedness} fist`;
        return `${hand.handedness} tracking`;
      })
      .join(" + ");

    emitStatus();
  });

  const camera = new Camera(videoElement, {
    onFrame: async () => {
      await hands.send({ image: videoElement });
    },
    width: 640,
    height: 360,
  });

  return {
    async start() {
      await camera.start();
      emitStatus();
    },
  };
};
