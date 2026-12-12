import type { NextFunction, Request, Response } from 'express';

/**
 * Response headers for a JSON API (the same set `helmet` gives, written out so there is no extra dependency).
 *  - nosniff: the browser must trust Content-Type (a snapshot can not be re-read as HTML).
 *  - HSTS: browsers talk to this host over https only. Vercel already serves https; this makes it sticky.
 *  - X-Frame-Options + CSP frame-ancestors: the API can not be embedded in another site (clickjacking).
 *  - CSP default-src 'none': an API reply never needs to load anything, so XSS via a reply has nothing to run.
 *  - no-store: tokens, case details and camera frames are not kept in browser or proxy caches.
 * No Cross-Origin-Resource-Policy header on purpose: the dashboard on another origin calls this API (CORS decides who).
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cache-Control': 'no-store',
};

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  next();
}
