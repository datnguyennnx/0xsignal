import type { AuthMeResponse } from "@0xsignal/shared";
import { refreshTokenPath, registerAuthedApiRoot } from "@/lib/route-registry";
import { API_BASE, fetchJson } from "./client";

export const AUTH_ME_API_ROOT = "/auth/me";

registerAuthedApiRoot(AUTH_ME_API_ROOT);

export function getAuthMe() {
  return fetchJson<AuthMeResponse>(`${API_BASE}${AUTH_ME_API_ROOT}`);
}

export function logout() {
  return fetchJson(`${API_BASE}/auth/logout`, {
    method: "POST",
  });
}

export function updateProfile(params: { displayName: string }) {
  return fetchJson<{
    userId: string;
    provider: string;
    avatarUrl: string | null;
    displayName: string | null;
  }>(`${API_BASE}${AUTH_ME_API_ROOT}/profile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function exchangeCode(code: string) {
  return fetchJson<{
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
  }>(`${API_BASE}/auth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
}

export function refreshToken() {
  return fetchJson<{
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
  }>(`${API_BASE}${refreshTokenPath()}`, {
    method: "POST",
  });
}
