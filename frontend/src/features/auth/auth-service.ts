/**
 * Frontend authentication service handling login, registration, and session lifecycle.
 *
 * NOTE (Phase 2.1 Security Hardening):
 * All browser authentication is managed securely via HttpOnly session cookies (tr_session).
 * Tokens are never persisted to localStorage or sessionStorage.
 */

import { apiClient } from "@/lib/api-client";
import type {
  AdminLoginCredentials,
  AuthResponseData,
  LoginCredentials,
  RegisterCredentials,
  UserProfile,
} from "./types";

export async function registerStudent(credentials: RegisterCredentials): Promise<AuthResponseData> {
  const response = await apiClient<AuthResponseData>("/auth/register", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  return response.data as AuthResponseData;
}

export async function loginStudent(credentials: LoginCredentials): Promise<AuthResponseData> {
  const response = await apiClient<AuthResponseData>("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  return response.data as AuthResponseData;
}

export async function loginAdmin(credentials: AdminLoginCredentials): Promise<AuthResponseData> {
  const response = await apiClient<AuthResponseData>("/auth/admin/login", {
    method: "POST",
    body: JSON.stringify(credentials),
  });

  return response.data as AuthResponseData;
}

export async function getCurrentUser(): Promise<UserProfile> {
  const response = await apiClient<UserProfile>("/auth/me", {
    method: "GET",
  });

  return response.data as UserProfile;
}

export async function logout(): Promise<void> {
  await apiClient<{ message: string }>("/auth/logout", {
    method: "POST",
  });
}
