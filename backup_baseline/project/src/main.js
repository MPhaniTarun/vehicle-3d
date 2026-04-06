import "./styles.css";
import * as THREE from "three";
import { createAnimationManager } from "./animations.js";
import { createApiClient } from "./api.js";
import { createVehicleControls } from "./controls.js";
import { createExplodeController } from "./explode.js";
import { createGestureController } from "./gestureController.js";
import { createHologramController } from "./hologram.js";
import { createSceneSystem } from "./scene.js";
import { createStore, mergeState } from "./state.js";
import { createUi } from "./ui.js";
import { createLogger } from "./utils/logger.js";

const root = document.querySelector("#app");
const store = createStore();
const ui = createUi({
  root,
  onAction: (action, payload) => dispatch(action, payload),
});

const logger = createLogger({
  onUpdate: (entries) => ui.renderLogs(entries),
});

const sceneSystem = createSceneSystem({
  canvas: ui.canvas,
  logger,
});
const animator = createAnimationManager();
const api = createApiClient();
const explodeController = createExplodeController({ logger });
const hologramController = createHologramController({ logger });

let vehicleRoot = null;
let gestureController = null;
let showcaseRotation = 0;
let currentYaw = 0;
let targetYaw = 0;
const lightLevels = {
  headlight: 0,
  brake: 0,
};

const updateState = (updates) => store.setState((current) => mergeState(current, updates));

const controlsSystem = createVehicleControls({
  camera: sceneSystem.camera,
  renderer: sceneSystem.renderer,
  target: new THREE.Vector3(0, 1.2, 0),
  animator,
  onInteractionStart: () => {
    if (store.getState().showcase) {
      updateState({ showcase: false });
      logger.info("Showcase mode paused by manual interaction.");
    }
  },
});

const refreshModeLabel = () => {
  const state = store.getState();
  let modeLabel = "Normal";
  if (state.hologram) {
    modeLabel = "Hologram";
  } else if (state.exploded) {
    modeLabel = "Exploded";
  }
  updateState({ modeLabel });
};

const animateLightTransition = (type, enabled) => {
  animator.animate({
    from: lightLevels[type],
    to: enabled ? 1 : 0,
    duration: 680,
    onUpdate: (value) => {
      lightLevels[type] = value;
      sceneSystem.setVehicleLightLevel(type, value);
    },
  });
};

const applyExplodeProgress = (target) => {
  explodeController.setExplodeLevel(target);
  updateState({
    explodeProgress: target,
    exploded: target > 0.03,
  });
  refreshModeLabel();
};

const syncBackendStatus = async () => {
  try {
    const status = await api.getStatus();
    updateState({
      brakeOn: status.brakeOn,
      headlightOn: status.headlightOn,
    });
    animateLightTransition("brake", status.brakeOn);
    animateLightTransition("headlight", status.headlightOn);
  } catch (error) {
    logger.warn(`Backend polling issue: ${error.message}`);
  }
};

const dispatch = async (action, payload = {}) => {
  const currentState = store.getState();

  switch (action) {
    case "toggleBrake": {
      const status = await api.toggleBrake();
      updateState({ brakeOn: status.brakeOn });
      animateLightTransition("brake", status.brakeOn);
      logger.info(`Brake lights ${status.brakeOn ? "enabled" : "disabled"}.`);
      break;
    }
    case "toggleHeadlight": {
      const status = await api.toggleHeadlight();
      updateState({ headlightOn: status.headlightOn });
      animateLightTransition("headlight", status.headlightOn);
      logger.info(`Headlights ${status.headlightOn ? "enabled" : "disabled"}.`);
      break;
    }
    case "toggleHologram": {
      if (!vehicleRoot) {
        return;
      }
      const nextValue = !currentState.hologram;
      updateState({ hologram: nextValue, showcase: false });
      if (nextValue) {
        hologramController.enable(vehicleRoot, sceneSystem.scene);
        sceneSystem.setSceneMood("hologram");
      } else {
        hologramController.disable(vehicleRoot, sceneSystem.scene);
        sceneSystem.setSceneMood("normal");
      }
      refreshModeLabel();
      break;
    }
    case "explodeView": {
      updateState({ showcase: false });
      explodeController.setExploded(true);
      updateState({
        explodeProgress: 1,
        exploded: true,
      });
      refreshModeLabel();
      logger.info("Exploded view enabled.");
      break;
    }
    case "assembleView": {
      explodeController.setExploded(false);
      updateState({ hologram: false });
      if (vehicleRoot) {
        hologramController.disable(vehicleRoot, sceneSystem.scene);
        sceneSystem.setSceneMood("normal");
      }
      updateState({
        explodeProgress: 0,
        exploded: false,
      });
      refreshModeLabel();
      logger.info("Vehicle returned to assembled presentation.");
      break;
    }
    case "toggleShowcase": {
      const nextValue = !currentState.showcase;
      updateState({
        showcase: nextValue,
        hologram: nextValue ? false : currentState.hologram,
      });
      if (nextValue && vehicleRoot) {
        hologramController.disable(vehicleRoot, sceneSystem.scene);
        sceneSystem.setSceneMood("normal");
        explodeController.setExploded(false);
        updateState({
          explodeProgress: 0,
          exploded: false,
        });
      }
      refreshModeLabel();
      logger.info(`Showcase mode ${nextValue ? "active" : "idle"}.`);
      break;
    }
    case "resetView":
      controlsSystem.transitionToPreset("reset");
      break;
    case "frontView":
      controlsSystem.transitionToPreset("front");
      break;
    case "sideView":
      controlsSystem.transitionToPreset("side");
      break;
    case "topView":
      controlsSystem.transitionToPreset("top");
      break;
    case "gestureRotate":
      if (currentState.showcase) {
        updateState({ showcase: false });
      }
      targetYaw += payload.amount ?? 0;
      break;
    case "gestureExplode": {
      updateState({ showcase: false });
      const nextProgress = THREE.MathUtils.clamp(
        explodeController.getProgress() + (payload.delta ?? 0) * 2.8,
        0,
        1,
      );
      explodeController.setExplodeLevel(nextProgress);
      updateState({
        explodeProgress: nextProgress,
        exploded: nextProgress > 0.03,
      });
      refreshModeLabel();
      break;
    }
    default:
      break;
  }
};

store.subscribe((state) => {
  ui.renderState(state);
});
ui.renderState(store.getState());

const initialize = async () => {
  try {
    const loadResult = await sceneSystem.loadModel("/models/rimac/source/rimac.glb");
    vehicleRoot = loadResult.root;
    explodeController.setup(vehicleRoot);
    gestureController = createGestureController({
      videoElement: ui.video,
      logger,
      onAction: dispatch,
      onStatePatch: updateState,
    });
    await gestureController.start();
    await syncBackendStatus();
    setInterval(syncBackendStatus, 1000);
    logger.info("Vehicle interface initialized.");
  } catch (error) {
    logger.error(`Initialization failed: ${error.message}`);
  }
};

window.addEventListener("resize", () => sceneSystem.resize());
sceneSystem.resize();
initialize();

const clock = new THREE.Clock();
const loop = () => {
  const delta = clock.getDelta();
  animator.update(delta);
  explodeController.update(delta);
  controlsSystem.update();

  const state = store.getState();
  if (state.showcase && sceneSystem.modelContainer) {
    showcaseRotation += delta * 0.23;
    targetYaw = showcaseRotation;
  }

  if (vehicleRoot) {
    currentYaw = THREE.MathUtils.lerp(currentYaw, targetYaw, 0.09);
    vehicleRoot.rotation.y = currentYaw;
    const liveExplodeLevel = explodeController.getProgress();
    if (Math.abs(liveExplodeLevel - store.getState().explodeProgress) > 0.001) {
      updateState({
        explodeProgress: liveExplodeLevel,
        exploded: liveExplodeLevel > 0.03,
      });
      refreshModeLabel();
    }
  }

  sceneSystem.updateSceneEffects({ delta, hologram: state.hologram });
  sceneSystem.render();
  requestAnimationFrame(loop);
};

loop();
