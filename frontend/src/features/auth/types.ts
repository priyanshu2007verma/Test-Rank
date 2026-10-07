/**
 * TypeScript type definitions for authentication and user identity.
 */

export interface StudentProfile {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  discord_id: string | null;
  role: "ROLE_STUDENT";
  is_active: boolean;
  registered_at: string;
}

export interface AdminProfile {
  username: string;
  role: "ROLE_ADMIN";
}

export type UserProfile = StudentProfile | AdminProfile;

export interface RegisterCredentials {
  username: string;
  password: string;
  display_name: string;
  discord_id?: string | null;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AdminLoginCredentials {
  username: string;
  password: string;
}

export interface AuthResponseData {
  access_token: string;
  token_type: string;
  expires_in: number;
  csrf_token: string;
  user: UserProfile;
}

export interface CsrfResponseData {
  csrf_token: string;
}
