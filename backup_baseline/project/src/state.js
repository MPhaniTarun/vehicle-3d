const baseState = {
  hologram: false,
  exploded: false,
  brakeOn: false,
  headlightOn: false,
  showcase: false,
  gestureControl: false,
  detectedGesture: "No gesture",
  gestureAction: "Idle",
  modeLabel: "Normal",
  explodeProgress: 0,
  rotationVelocity: 0,
};

export const createStore = (initialState = {}) => {
  let state = { ...baseState, ...initialState };
  const listeners = new Set();

  return {
    getState: () => state,
    setState: (updater) => {
      const nextState =
        typeof updater === "function" ? updater(state) : { ...state, ...updater };
      state = nextState;
      listeners.forEach((listener) => listener(state));
      return state;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

export const mergeState = (previousState, updates) => ({
  ...previousState,
  ...updates,
});
