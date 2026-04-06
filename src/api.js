const API_BASE = "http://localhost:3000";

async function request(path) {
  const response = await fetch(`${API_BASE}${path}`);

  if (!response.ok) {
    throw new Error(`API request failed for ${path}: ${response.status}`);
  }

  return response.json();
}

export async function getStatus() {
  return request("/status");
}

export async function toggleBrake() {
  return request("/toggle-brake");
}

export async function toggleHeadlight() {
  return request("/toggle-headlight");
}
