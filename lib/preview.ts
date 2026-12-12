/**
 * /preview/* pages: the real screens with in-memory mock data, no login, nothing sent to the API or Supabase.
 * ON by default: the microsite (publish/site/index.html, section "System") links judges here for every role, and the
 * Top 5 rules require the live demo to stay up until the results. Mock data only, so no personal data is exposed.
 * Set NEXT_PUBLIC_PREVIEW_OFF=1 to turn them off after the results (404, and the login check applies to /preview).
 * (2 Dec security review finding 16 had made it opt-in; reverted 4 Dec because it would break the submitted microsite.)
 */
export const PREVIEW_ON = process.env.NEXT_PUBLIC_PREVIEW_OFF !== "1";
