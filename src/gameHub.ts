import {
  HubConnectionBuilder,
  LogLevel,
} from "@microsoft/signalr";

const API_URL = "http://localhost:5000";
const HUB_URL = `${API_URL}/hubs/game`;

async function authenticate() {
  // 1. Check existing login
  let response = await fetch(`${API_URL}/api/me`, {
    credentials: "include",
  });

  if (response.ok) {
    console.log("Already authenticated:", await response.json());
    return;
  }

  if (response.status !== 401) {
    throw new Error(`GET /api/me failed: ${response.status}`);
  }

  // 2. Try refreshing the access token
  response = await fetch(`${API_URL}/api/refresh-token`, {
    method: "POST",
    credentials: "include",
  });

  if (response.ok) {
    console.log("Session refreshed.");
    return;
  }

  if (response.status !== 401) {
    throw new Error(`Token refresh failed: ${response.status}`);
  }

  // 3. Create a guest account
  response = await fetch(`${API_URL}/api/guest`, {
    method: "POST",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(`Guest creation failed: ${response.status}`);
  }

  console.log("Guest created:", await response.json());
}

export const gameConnection = new HubConnectionBuilder()
  .withUrl(HUB_URL, {
    withCredentials: true,
  })
  .configureLogging(LogLevel.Information)
  .build();

export async function connectToGameHub() {
  await authenticate();

  await gameConnection.start();

  console.log("Connected to GameHub!");

  // First actual hub invocation
  const config = await gameConnection.invoke("GetGameConfig");

  console.log("Game configuration:", config);
}
