import path from "node:path";
import { fileURLToPath } from "node:url";

import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Phase 1A Reliability Hardening: Validate NEXT_PUBLIC_API_BASE_URL for production builds
if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD || (process.env.NODE_ENV === "production" && process.env.npm_lifecycle_event === "build")) {
  const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  // Same-origin proxy configuration is valid in production:
  // '/' or '/api' means frontend routes through same-origin Netlify proxy to /api/v1/...
  if (apiUrl === "/" || apiUrl === "/api" || apiUrl === "/api/") {
    // When using same-origin proxy in production build, validate BACKEND_UPSTREAM_URL
    const upstream = process.env.BACKEND_UPSTREAM_URL?.trim();
    if (!upstream) {
      throw new Error(
        "\n[CRITICAL CONFIGURATION ERROR] BACKEND_UPSTREAM_URL is required when NEXT_PUBLIC_API_BASE_URL is configured for same-origin proxy ('/' or '/api').\n" +
          "Configure a valid HTTPS backend URL (e.g. https://testrank-backend-staging-xyz.a.run.app).\n"
      );
    }
    let parsedUpstream;
    try {
      parsedUpstream = new URL(upstream);
    } catch {
      throw new Error(
        `\n[CRITICAL CONFIGURATION ERROR] BACKEND_UPSTREAM_URL is malformed ('${upstream}'). Must be a valid absolute HTTPS URL.\n`
      );
    }
    const allowLocalE2E =
      process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E === "true" ||
      process.env.ALLOW_LOCAL_E2E === "true";
    const isLocalLoopback =
      parsedUpstream.hostname === "localhost" || parsedUpstream.hostname === "127.0.0.1";

    if (parsedUpstream.protocol !== "https:" && !(allowLocalE2E && isLocalLoopback)) {
      throw new Error(
        `\n[CRITICAL CONFIGURATION ERROR] BACKEND_UPSTREAM_URL must use 'https://' protocol (received '${parsedUpstream.protocol}//').\n`
      );
    }
  } else if (!apiUrl) {
    throw new Error(
      "\n[CRITICAL CONFIGURATION ERROR] NEXT_PUBLIC_API_BASE_URL is required for production builds.\n" +
        "You must configure a valid HTTPS backend URL (e.g. https://miraculous-wonder-production-9654.up.railway.app) " +
        "or same-origin proxy path ('/' or '/api').\n"
    );
  } else {
    let parsed;
    try {
      parsed = new URL(apiUrl);
    } catch {
      throw new Error(
        `\n[CRITICAL CONFIGURATION ERROR] NEXT_PUBLIC_API_BASE_URL is malformed ('${apiUrl}'). Must be a valid absolute HTTPS URL or same-origin proxy.\n`
      );
    }

    const allowLocalE2E =
      process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E === "true" ||
      process.env.ALLOW_LOCAL_E2E === "true";
    const isLocalLoopback =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

    if (parsed.protocol !== "https:" && !(allowLocalE2E && isLocalLoopback)) {
      throw new Error(
        `\n[CRITICAL CONFIGURATION ERROR] NEXT_PUBLIC_API_BASE_URL must use 'https://' protocol in production (received '${parsed.protocol}//').\n`
      );
    }
  }
}

export function validateBackendUpstreamUrl(url) {
  if (!url || typeof url !== "string" || !url.trim()) {
    throw new Error(
      "[CRITICAL CONFIGURATION ERROR] BACKEND_UPSTREAM_URL is required when using same-origin proxy in production/staging.\n" +
        "Configure a valid HTTPS backend URL (e.g. https://testrank-backend-staging-xyz.a.run.app)."
    );
  }
  const trimmed = url.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      `[CRITICAL CONFIGURATION ERROR] BACKEND_UPSTREAM_URL is malformed ('${trimmed}'). Must be a valid absolute URL.`
    );
  }
  const allowLocalE2E =
    process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E === "true" ||
    process.env.ALLOW_LOCAL_E2E === "true";
  const isLocalLoopback =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

  if (parsed.protocol !== "https:" && !(allowLocalE2E && isLocalLoopback)) {
    throw new Error(
      `[CRITICAL CONFIGURATION ERROR] BACKEND_UPSTREAM_URL must use 'https://' protocol (received '${parsed.protocol}//').`
    );
  }
  return trimmed.replace(/\/+$/, "");
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: __dirname,
  async rewrites() {
    // Only configure rewrites when same-origin proxy is active
    const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
    const isProxy = apiUrl === "/" || apiUrl === "/api" || apiUrl === "/api/";
    const upstream = process.env.BACKEND_UPSTREAM_URL?.trim();

    if (isProxy || upstream) {
      const targetBase = validateBackendUpstreamUrl(upstream);
      return [
        {
          source: "/api/v1/:path*",
          destination: `${targetBase}/api/v1/:path*`,
        },
      ];
    }
    return [];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
