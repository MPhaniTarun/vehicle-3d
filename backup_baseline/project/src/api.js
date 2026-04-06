const API_BASE = "http://localhost:3000";

const requestJson = async (path) => {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    throw new Error(`API request failed: ${path}`);
  }

  return response.json();
};

export const createApiClient = () => ({
  toggleBrake: () => requestJson("/toggle-brake"),
  toggleHeadlight: () => requestJson("/toggle-headlight"),
  getStatus: () => requestJson("/status"),
});
