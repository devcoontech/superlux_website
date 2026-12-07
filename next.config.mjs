/**
 * Security headers for every page. The policy only allows what the site really uses:
 * - scripts and styles from this site (Next.js needs inline bootstrap scripts, so 'unsafe-inline' stays for now);
 * - API calls to NEXT_PUBLIC_API_URL only;
 * - images from this site and any https address (vehicle photos and logos can be uploaded or linked in the dashboard);
 * - no framing by other sites, no plugins, forms post only here (payments redirect to Stripe/PayPal by navigation).
 */
const api = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");
const dev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https: ${api}`,
  `media-src 'self' https: ${api}`,
  "font-src 'self' data:",
  `connect-src 'self' ${api}${dev ? " ws: http://localhost:*" : ""}`,
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Public business content is server-rendered so it is readable without JS (SEO-04).
  poweredByHeader: false,
  // The site uses plain <img> tags, so the image optimizer endpoint is switched off: less attack surface.
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};
export default nextConfig;
