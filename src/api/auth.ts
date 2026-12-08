import type { Me } from "../types";

export const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:5000";

// Thrown on HTTP 429 so the UI can explain why instead of showing a raw status.
export class RateLimitError extends Error {
  constructor(
    message = "Too many requests from this network. Please wait a moment and try again.",
  ) {
    super(message);
    this.name = "RateLimitError";
  }
}

// A POST that sends and accepts cookies, with an optional JSON body.
function post(path: string, body?: unknown): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// Refresh tokens are single use, so two refreshes must never run in parallel.
// Everyone shares one running request. true = refreshed, false = no session.
let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const response = await post("/api/refresh-token");
      if (response.ok) return true;
      if (response.status === 401) return false;
      if (response.status === 429) throw new RateLimitError();
      throw new Error(`Token refresh failed: ${response.status}`);
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

// For endpoints that need a login: on 401, refresh once and retry once. Never loops.
async function authedPost(path: string, body?: unknown): Promise<Response> {
  const first = await post(path, body);
  if (first.status !== 401) return first;
  if (!(await refreshSession())) return first;
  return post(path, body);
}

async function createGuest(): Promise<void> {
  let response = await post("/api/guest");
  // 409 = name collision, the contract says retry once.
  if (response.status === 409) response = await post("/api/guest");
  if (response.status === 429) {
    throw new RateLimitError(
      "Too many new guest accounts from this network. Please wait a few minutes and try again.",
    );
  }
  if (!response.ok) {
    throw new Error(`Guest creation failed: ${response.status}`);
  }
}

// Follows the contract: /api/me -> /api/refresh-token -> /api/guest.
// Resolves when the browser holds a valid login cookie.
async function authenticateOnce(): Promise<void> {
  const me = await fetch(`${API_URL}/api/me`, { credentials: "include" });
  if (me.ok) return;
  if (me.status === 429) throw new RateLimitError();
  if (me.status !== 401) {
    throw new Error(`GET /api/me failed: ${me.status}`);
  }

  if (await refreshSession()) return;

  await createGuest();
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

export async function getMe(): Promise<Me> {
  const response = await fetch(`${API_URL}/api/me`, { credentials: "include" });
  if (response.status === 429) throw new RateLimitError();
  if (!response.ok) throw new Error(`GET /api/me failed: ${response.status}`);
  return (await response.json()) as Me;
}

// Best-effort extraction of a readable message from an error response.
async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as unknown;
    if (typeof data === "string" && data) return data;
    if (Array.isArray(data)) {
      const first = data[0] as unknown;
      if (typeof first === "string") return first;
      if (first && typeof first === "object" && "description" in first) {
        return String((first as { description: unknown }).description);
      }
    }
    if (data && typeof data === "object") {
      const o = data as Record<string, unknown>;
      if (o.errors && typeof o.errors === "object") {
        const first = Object.values(o.errors as Record<string, unknown>).flat()[0];
        if (typeof first === "string") return first;
      }
      for (const key of ["detail", "message", "title"]) {
        const v = o[key];
        if (typeof v === "string" && v) return v;
      }
    }
  } catch {
    // body was not JSON; fall through
  }
  return `${fallback} (${response.status})`;
}

export async function login(userName: string, password: string): Promise<void> {
  const response = await post("/api/login", { userName, password });
  if (response.ok) return;
  // 401 covers wrong password, unknown user, guest account and lockout,
  // so the contract wants one generic message.
  if (response.status === 401) {
    throw new Error(
      "Wrong username or password, or the account is temporarily locked.",
    );
  }
  if (response.status === 429) throw new RateLimitError();
  throw new Error(await readError(response, "Login failed"));
}

// Turns the current guest into a registered player (role becomes Member).
export async function register(
  userName: string,
  password: string,
  confirmPassword: string,
): Promise<void> {
  const response = await authedPost("/api/register", {
    userName,
    password,
    confirmPassword,
  });
  if (response.ok) return;
  if (response.status === 401) {
    throw new Error("Your session ended. Reload the page and try again.");
  }
  if (response.status === 429) throw new RateLimitError();
  throw new Error(await readError(response, "Registration failed"));
}

// Always 200 per the contract, cookies are cleared.
export async function logout(): Promise<void> {
  const response = await post("/api/logout");
  if (response.status === 429) throw new RateLimitError();
  if (!response.ok) throw new Error(await readError(response, "Logout failed"));
}
