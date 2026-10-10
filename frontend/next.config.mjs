import path from "node:path";
import { fileURLToPath } from "node:url";

import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Phase 1A Reliability Hardening: Validate NEXT_PUBLIC_API_BASE_URL for production builds
if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD || (process.env.NODE_ENV === "production" && process.env.npm_lifecycle_event === "build")) {
  const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!apiUrl) {
    throw new Error(
      "\n[CRITICAL CONFIGURATION ERROR] NEXT_PUBLIC_API_BASE_URL is required for production builds.\n" +
        "You must configure a valid HTTPS backend URL (e.g. https://miraculous-wonder-production-9654.up.railway.app).\n"
    );
  }

  let parsed;
  try {
    parsed = new URL(apiUrl);
  } catch {
    throw new Error(
      `\n[CRITICAL CONFIGURATION ERROR] NEXT_PUBLIC_API_BASE_URL is malformed ('${apiUrl}'). Must be a valid absolute URL.\n`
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

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: __dirname,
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
