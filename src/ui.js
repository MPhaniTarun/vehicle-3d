function setIndicator(element, on) {
  element.textContent = on ? "ON" : "OFF";
  element.dataset.active = String(on);
}

function renderLog(logContainer, logs) {
  logContainer.innerHTML = "";

  logs.slice(0, 4).forEach((entry) => {
    const item = document.createElement("div");
    item.className = "log-entry";
    item.textContent = entry;
    logContainer.appendChild(item);
  });
}

export function createUI(elements, handlers) {
  const buttons = {
    brake: document.querySelector("#toggle-brake"),
    headlight: document.querySelector("#toggle-headlight"),
    hologram: document.querySelector("#toggle-hologram"),
    explode: document.querySelector("#toggle-explode"),
    assemble: document.querySelector("#assemble-view"),
    showcase: document.querySelector("#toggle-showcase"),
    reset: document.querySelector("#camera-reset"),
  };

  buttons.brake.addEventListener("click", handlers.onBrakeToggle);
  buttons.headlight.addEventListener("click", handlers.onHeadlightToggle);
  buttons.hologram.addEventListener("click", handlers.onHologramToggle);
  buttons.explode.addEventListener("click", handlers.onExplodeToggle);
  buttons.assemble.addEventListener("click", handlers.onAssemble);
  buttons.showcase.addEventListener("click", handlers.onShowcaseToggle);
  buttons.reset.addEventListener("click", handlers.onResetView);

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => handlers.onViewChange(button.dataset.view));
  });

  return {
    render(state, logs) {
      setIndicator(elements.brakeState, state.brakeOn);
      setIndicator(elements.headlightState, state.headlightOn);
      elements.modeState.textContent = state.hologram ? "Hologram" : state.exploded ? "Exploded" : "Normal";
      elements.modeState.dataset.active = String(state.hologram || state.exploded);
      elements.showcaseState.textContent = state.showcase ? "ACTIVE" : "IDLE";
      elements.showcaseState.dataset.active = String(state.showcase);
      renderLog(elements.logFeed, logs);
    },
  };
}
