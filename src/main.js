import "./styles.css";
import { VehicleScene } from "./scene.js";
import { getStatus, toggleBrake, toggleHeadlight } from "./api.js";
import { HologramController } from "./hologram.js";
import { createExplodeController } from "./explode.js";
import { createUI } from "./ui.js";
import { createGestureController } from "./gestureController.js";

const elements = {
  viewer: document.querySelector("#viewer"),
  brakeState: document.querySelector("#brake-state"),
  headlightState: document.querySelector("#headlight-state"),
  modeState: document.querySelector("#mode-state"),
  showcaseState: document.querySelector("#showcase-state"),
  gestureControlState: document.querySelector("#gesture-control-state"),
  gestureName: document.querySelector("#gesture-name"),
  gestureAction: document.querySelector("#gesture-action"),
  logFeed: document.querySelector("#log-feed"),
  loadingScreen: document.querySelector("#loading-screen"),
  loadingText: document.querySelector("#loading-text"),
  loadingProgress: document.querySelector("#loading-progress"),
  gestureVideo: document.querySelector("#gesture-video"),
};

const scene = new VehicleScene(elements.viewer, {
  screen: elements.loadingScreen,
  text: elements.loadingText,
  progress: elements.loadingProgress,
});

let uiState = {
  hologram: false,
  exploded: false,
  brakeOn: false,
  headlightOn: false,
  showcase: false,
};

const logs = [];

function setNormalVisualMode() {
  hologram.setEnabled(false);
  explode.setExploded(false);
  scene.setAutoRotate(false);
  syncState({
    hologram: false,
    exploded: false,
    showcase: false,
  });
}

function pushLog(message) {
  logs.unshift(message);
  ui.render(uiState, logs);
}

function syncState(nextState) {
  uiState = { ...uiState, ...nextState };
  scene.setLightTargets(uiState);
  ui.render(uiState, logs);
}

async function refreshStatus() {
  try {
    const status = await getStatus();
    syncState(status);
  } catch (error) {
    console.error("Failed to fetch vehicle light status:", error);
  }
}

const hologram = new HologramController(scene);
const explode = createExplodeController({ logger: console });

const gestureController = createGestureController({
  videoElement: elements.gestureVideo,
  onAction: (action, payload = {}) => {
    switch (action) {
      case "toggleBrake":
        uiHandlers.onBrakeToggle();
        break;
      case "toggleHeadlight":
        uiHandlers.onHeadlightToggle();
        break;
      case "toggleHologram":
        uiHandlers.onHologramToggle();
        break;
      case "resetView":
        uiHandlers.onResetView();
        break;
      case "gestureRotate":
        if (uiState.showcase) {
          scene.setAutoRotate(false);
          syncState({ showcase: false });
        }
        scene.rotateVehicle(payload.amount ?? 0);
        break;
      case "gestureExplodeLevel":
        if (uiState.showcase) {
          scene.setAutoRotate(false);
          syncState({ showcase: false });
        }
        explode.setExplodeLevel(payload.level ?? 0);
        syncState({ exploded: (payload.level ?? 0) > 0.02 });
        break;
      default:
        break;
    }
  },
  getExplodeLevel: () => explode.getExplodeLevel(),
  onStatePatch: ({ gestureControl, detectedGesture, gestureAction }) => {
    elements.gestureControlState.textContent = gestureControl ? "ON" : "OFF";
    elements.gestureControlState.dataset.active = String(gestureControl);
    elements.gestureName.textContent = detectedGesture;
    elements.gestureAction.textContent = gestureAction;
  },
});

const uiHandlers = {
  async onBrakeToggle() {
    const status = await toggleBrake();
    syncState(status);
    pushLog(status.brakeOn ? "Brake system engaged" : "Brake system released");
  },
  async onHeadlightToggle() {
    const status = await toggleHeadlight();
    syncState(status);
    pushLog(status.headlightOn ? "Headlights online" : "Headlights offline");
  },
  onHologramToggle() {
    const nextValue = !uiState.hologram;
    if (uiState.showcase) {
      scene.setAutoRotate(false);
    }
    hologram.setEnabled(nextValue);
    syncState({ hologram: nextValue, showcase: false });
    pushLog(nextValue ? "Hologram mode enabled" : "Hologram mode disabled");
  },
  onExplodeToggle() {
    if (uiState.showcase) {
      scene.setAutoRotate(false);
    }
    explode.setExploded(true);
    syncState({ exploded: true, showcase: false });
    pushLog("Exploded inspection view engaged");
  },
  onAssemble() {
    setNormalVisualMode();
    pushLog("Vehicle restored to original presentation");
  },
  onShowcaseToggle() {
    const nextValue = !uiState.showcase;
    if (nextValue) {
      hologram.setEnabled(false);
      explode.setExploded(false);
      syncState({ hologram: false, exploded: false });
    }
    scene.setAutoRotate(nextValue);
    syncState({ showcase: nextValue });
    pushLog(nextValue ? "Showcase rotation enabled" : "Showcase rotation disabled");
  },
  onResetView() {
    scene.resetCamera();
    pushLog("Camera reset to default view");
  },
  onViewChange(view) {
    scene.setPresetView(view);
    pushLog(`Camera moved to ${view} view`);
  },
};

const ui = createUI(elements, uiHandlers);

window.addEventListener("resize", () => scene.resize());

async function boot() {
  await scene.init();
  hologram.bind(scene.getModel());
  explode.setup(scene.getModel());
  scene.addFrameHandler((delta, elapsedTime) => hologram.update(delta, elapsedTime));
  scene.addFrameHandler((delta) => explode.update(delta));
  scene.setInteractionCallback(() => {
    if (!uiState.showcase) {
      return;
    }

    scene.setAutoRotate(false);
    syncState({ showcase: false });
    pushLog("Showcase rotation paused by user interaction");
  });

  await refreshStatus();
  await gestureController.start();
  pushLog("Jarvis vehicle viewer online");
  scene.animate();
  window.setInterval(refreshStatus, 1000);
}

boot().catch((error) => {
  console.error("Failed to initialize viewer:", error);
  elements.loadingText.textContent = "Viewer initialization failed. Check the console for details.";
});
