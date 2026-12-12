/**
 * Supabase URL and public key for the browser, server and proxy clients.
 *
 * The key is read under two names: Supabase's current setup snippet uses
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, while ai-context/00_PROJECT.md (and the
 * team's Vercel env list) uses NEXT_PUBLIC_SUPABASE_ANON_KEY. Either one works.
 * Each name is written out in full so Next.js can inline it into the client bundle.
 * Never put the service role key here.
 */
// `||` (not `??`) so an empty value in Vercel also falls through to the other name.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

if (!supabaseUrl || !supabaseKey) {
  console.error(
    "Supabase env missing: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).",
  );
}
