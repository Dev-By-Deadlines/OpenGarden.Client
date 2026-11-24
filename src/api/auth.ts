export const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:5000";

// Helper: a POST request that sends and accepts cookies.
function post(path: string): Promise<Response> {
  return fetch(`${API_URL}${path}`, { method: "POST", credentials: "include" });
}

// Follows the contract: /api/me -> /api/refresh-token -> /api/guest.
// Resolves when the browser holds a valid login cookie.
async function authenticateOnce(): Promise<void> {
  // 1. Already logged in?
  let response = await fetch(`${API_URL}/api/me`, { credentials: "include" });
  if (response.ok) return;
  if (response.status !== 401) {
    throw new Error(`GET /api/me failed: ${response.status}`);
  }

  // 2. Try to refresh the access token
  response = await post("/api/refresh-token");
  if (response.ok) return;
  if (response.status !== 401) {
    throw new Error(`Token refresh failed: ${response.status}`);
  }

  // 3. Create a guest player
  response = await post("/api/guest");
  if (!response.ok) {
    throw new Error(`Guest creation failed: ${response.status}`);
  }
}

// If two callers ask at the same time (React StrictMode does this in dev),
// they share one running request instead of creating two guests.
let inFlight: Promise<void> | null = null;

export function ensureAuthenticated(): Promise<void> {
  if (!inFlight) {
    inFlight = authenticateOnce().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}
