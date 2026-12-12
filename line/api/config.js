// GET /api/config — public settings for the report, tracking and mission pages. The Longdo key is restricted to our domains by
// Longdo, so it is safe in the browser (like any web map key); it is still kept out of the repo.
// The LIFF id is public by design (it is in every liff.line.me link). The API base is public too: the tracking page
// calls GET {apiUrl}/track/:token (and the mission page GET {apiUrl}/mission/:token) straight from the browser, so the backend's per-IP rate limit counts each viewer
// (a proxy here would put every viewer behind one IP). phaima-api must list this site in CORS_ORIGINS.
export function GET() {
  return new Response(
    JSON.stringify({
      longdoKey: process.env.LONGDO_API_KEY ?? '',
      liffId: process.env.LIFF_ID ?? '',
      apiUrl: process.env.API_URL ?? '',
      // the dashboard app: the mission page sends the crew's GPS to its /api/mission-location
      dashboardUrl: process.env.DASHBOARD_URL || 'https://phaima-chuayma.vercel.app',
    }),
    { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } },
  );
}
