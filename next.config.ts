import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // hides the round "N" badge that Next.js shows on the dev server (it is not part of the app)
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    // CSP is Report-Only on purpose: Next inline scripts, the Longdo map and Supabase would break under an enforcing policy
    // we have not tested against every page. Watch the browser console for violations, then switch to Content-Security-Policy.
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://api.longdo.com https://*.longdo.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "font-src 'self' data: https:",
      "connect-src 'self' https: wss:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; ");
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=()" },
          { key: "Content-Security-Policy-Report-Only", value: csp },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
