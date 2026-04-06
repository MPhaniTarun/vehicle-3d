const buttonMarkup = [
  { action: "toggleBrake", label: "Toggle Brake Lights" },
  { action: "toggleHeadlight", label: "Toggle Headlights" },
  { action: "toggleHologram", label: "Hologram Mode" },
  { action: "explodeView", label: "Explode View" },
  { action: "assembleView", label: "Assemble View" },
  { action: "toggleShowcase", label: "Showcase Mode" },
  { action: "resetView", label: "Reset View" },
  { action: "frontView", label: "Front View" },
  { action: "sideView", label: "Side View" },
  { action: "topView", label: "Top View" },
];

const createStatusMarkup = () => `
  <div class="status-grid">
    <div class="status-card"><span>Brake</span><strong data-status="brakeOn">OFF</strong></div>
    <div class="status-card"><span>Headlights</span><strong data-status="headlightOn">OFF</strong></div>
    <div class="status-card"><span>Mode</span><strong data-status="modeLabel">Normal</strong></div>
    <div class="status-card"><span>Showcase</span><strong data-status="showcase">IDLE</strong></div>
    <div class="status-card"><span>Gesture Control</span><strong data-status="gestureControl">OFF</strong></div>
    <div class="status-card"><span>Detected Gesture</span><strong data-status="detectedGesture">No gesture</strong></div>
  </div>
`;

export const createUi = ({ root, onAction }) => {
  root.innerHTML = `
    <div class="app-shell">
      <div class="scene-layer">
        <canvas id="vehicle-canvas"></canvas>
        <div class="background-bloom"></div>
      </div>
      <aside class="hud-panel">
        <div class="hud-title">
          <p>Rimac Nevera</p>
          <h1>Electric Hypercar Interface</h1>
        </div>
        <div class="hud-subline">
          <span>Luxury showroom diagnostics</span>
          <span>Chrome gesture ready</span>
        </div>
        <div class="button-grid">
          ${buttonMarkup
            .map(
              (button) =>
                `<button type="button" class="hud-button" data-action="${button.action}">${button.label}</button>`,
            )
            .join("")}
        </div>
        ${createStatusMarkup()}
        <section class="log-panel">
          <div class="panel-heading">
            <span>System Log</span>
          </div>
          <div class="log-entries" id="system-log"></div>
        </section>
        <section class="log-panel">
          <div class="panel-heading">
            <span>Gesture Action</span>
          </div>
          <div class="gesture-state" id="gesture-state">Idle</div>
        </section>
      </aside>
      <div class="webcam-panel">
        <video id="gesture-video" autoplay muted playsinline></video>
        <div class="webcam-caption">Gesture Input</div>
      </div>
    </div>
  `;

  root.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => onAction(button.dataset.action));
  });

  const actionButtons = Object.fromEntries(
    [...root.querySelectorAll("[data-action]")].map((button) => [button.dataset.action, button]),
  );

  const statusNodes = Object.fromEntries(
    [...root.querySelectorAll("[data-status]")].map((node) => [node.dataset.status, node]),
  );
  const logContainer = root.querySelector("#system-log");
  const gestureState = root.querySelector("#gesture-state");

  const renderState = (state) => {
    statusNodes.brakeOn.textContent = state.brakeOn ? "ON" : "OFF";
    statusNodes.headlightOn.textContent = state.headlightOn ? "ON" : "OFF";
    statusNodes.modeLabel.textContent = state.modeLabel;
    statusNodes.showcase.textContent = state.showcase ? "ACTIVE" : "IDLE";
    statusNodes.gestureControl.textContent = state.gestureControl ? "ON" : "OFF";
    statusNodes.detectedGesture.textContent = state.detectedGesture;
    gestureState.textContent = state.gestureAction;

    actionButtons.toggleBrake?.classList.toggle("is-active", state.brakeOn);
    actionButtons.toggleHeadlight?.classList.toggle("is-active", state.headlightOn);
    actionButtons.toggleHologram?.classList.toggle("is-active", state.hologram);
    actionButtons.toggleShowcase?.classList.toggle("is-active", state.showcase);
    actionButtons.explodeView?.classList.toggle("is-active", state.exploded);
    actionButtons.assembleView?.classList.toggle("is-active", !state.exploded);
  };

  const renderLogs = (entries) => {
    logContainer.innerHTML = entries
      .map(
        (entry) => `
          <div class="log-entry log-${entry.level}">
            <span>${entry.timestamp}</span>
            <p>${entry.message}</p>
          </div>
        `,
      )
      .join("");
  };

  return {
    canvas: root.querySelector("#vehicle-canvas"),
    video: root.querySelector("#gesture-video"),
    renderState,
    renderLogs,
  };
};
