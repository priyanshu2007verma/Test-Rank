/**
 * Browser authentication storage and CSRF utilities.
 *
 * NOTE (Phase 2.1 Security Hardening):
 * Storing authentication JWT tokens in JavaScript-accessible storage (localStorage or
 * sessionStorage) is strictly forbidden to protect against token exfiltration (XSS).
 *
 * Browser authentication relies exclusively on secure HttpOnly session cookies (tr_session),
 * which the browser automatically manages and transmits when credentials: "include" is set.
 *
 * JavaScript only accesses the double-submit CSRF cookie (tr_csrf) to attach the
 * X-CSRF-Token header on state-changing requests.
 */

export const CSRF_COOKIE_NAME = "tr_csrf";

/**
 * In-memory runtime storage for the CSRF token.
 * Necessary for cross-origin deployments where the backend domain cookie (tr_csrf)
 * cannot be read by JavaScript on the frontend domain via document.cookie.
 * Strictly held in JavaScript memory; NEVER written to localStorage or sessionStorage.
 */
let inMemoryCsrfToken: string | null = null;

/**
 * Set the in-memory CSRF token received from authentication or CSRF refresh endpoints.
 */
export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token && typeof token === "string" ? token.trim() : null;
}

/**
 * Clear the in-memory CSRF token upon logout or session invalidation.
 */
export function clearCsrfToken(): void {
  inMemoryCsrfToken = null;
}

/**
 * Retrieve the current CSRF token.
 * Prioritizes the in-memory runtime token (required for cross-origin production deployments),
 * falling back to document.cookie in same-origin environments.
 * Returns null in SSR environments or if no token is available.
 */
export function getCsrfToken(): string | null {
  if (inMemoryCsrfToken) {
    return inMemoryCsrfToken;
  }
  if (typeof document === "undefined") {
    return null;
  }
  try {
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${CSRF_COOKIE_NAME}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

/**
 * @deprecated Removed in Phase 2.1. Authentication uses HttpOnly cookies.
 */
export function getStoredToken(): string | null {
  return null;
}

/**
 * @deprecated Removed in Phase 2.1. Authentication uses HttpOnly cookies.
 */
export function setStoredToken(_token: string): void {
  // No-op: JWT storage in localStorage is disabled for security hardening.
}

/**
 * @deprecated Removed in Phase 2.1. Authentication uses HttpOnly cookies.
 */
export function clearStoredToken(): void {
  // No-op: Session termination is handled server-side via cookie clearance.
}
