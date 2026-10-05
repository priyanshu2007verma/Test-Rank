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
 * Retrieve the current CSRF token from browser cookies.
 * Returns null in SSR environments or if the cookie is not set.
 */
export function getCsrfToken(): string | null {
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
