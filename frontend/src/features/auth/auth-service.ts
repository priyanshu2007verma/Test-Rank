/**
 * Frontend authentication service handling login, registration, and session lifecycle.
 *
 * NOTE (Phase 2.1 Security Hardening):
 * All browser authentication is managed securely via HttpOnly session cookies (tr_session).
 * Tokens are never persisted to localStorage or sessionStorage.
 */

import { apiClient } from "@/lib/api-client";
import { clearCsrfToken, getCsrfToken, setCsrfToken } from "@/lib/auth/token-storage";
import type {
  AdminLoginCredentials,
  AuthResponseData,
  CsrfResponseData,
  LoginCredentials,
  RegisterCredentials,
  UserProfile,
} from "./types";

export async function registerStudent(credentials: RegisterCredentials): Promise<AuthResponseData> {
  const response = await apiClient<AuthResponseData>("/auth/register", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  const authData = response.data as AuthResponseData;
  if (authData?.csrf_token) {
    setCsrfToken(authData.csrf_token);
  }
  return authData;
}

export async function loginStudent(credentials: LoginCredentials): Promise<AuthResponseData> {
  const response = await apiClient<AuthResponseData>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  const authData = response.data as AuthResponseData;
  if (authData?.csrf_token) {
    setCsrfToken(authData.csrf_token);
  }
  return authData;
}

export async function loginAdmin(credentials: AdminLoginCredentials): Promise<AuthResponseData> {
  const response = await apiClient<AuthResponseData>("/auth/admin/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  const authData = response.data as AuthResponseData;
  if (authData?.csrf_token) {
    setCsrfToken(authData.csrf_token);
  }
  return authData;
}

/**
 * Fetch and store the current CSRF token from the backend /auth/csrf endpoint.
 * Utilized during session restoration across page reloads.
 */
export async function fetchCsrfToken(): Promise<string> {
  const response = await apiClient<CsrfResponseData>("/auth/csrf", {
    method: "GET",
  });

  const token = response.data?.csrf_token || "";
  if (token) {
    setCsrfToken(token);
  }
  return token;
}

/**
 * Ensure a valid CSRF token exists in memory, fetching one if not already present.
 */
export async function ensureCsrfToken(): Promise<string> {
  const existing = getCsrfToken();
  if (existing) {
    return existing;
  }
  return await fetchCsrfToken();
}

export async function getCurrentUser(): Promise<UserProfile> {
  const response = await apiClient<UserProfile>("/auth/me", {
    method: "GET",
  });

  return response.data as UserProfile;
}

export async function logout(): Promise<void> {
  try {
    await apiClient<{ message: string }>("/auth/logout", {
      method: "POST",
    });
  } finally {
    clearCsrfToken();
  }
}
