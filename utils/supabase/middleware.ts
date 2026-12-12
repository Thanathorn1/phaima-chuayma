import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { PREVIEW_ON } from "@/lib/preview";
import { supabaseKey, supabaseUrl } from "./env";


/**
 * Refreshes the Supabase session cookie on every request and sends signed-out
 * visitors to /login. Called from proxy.ts (Next 16 name for middleware).
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() validates the token with Supabase. Do not replace it with getSession().
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // mock preview, no login (lib/preview.ts: on unless NEXT_PUBLIC_PREVIEW_OFF=1)
  if (PREVIEW_ON && request.nextUrl.pathname.startsWith("/preview")) return response;

  // /join is public: a new leader or member has no account yet (POST /api/join creates it).
  if (request.nextUrl.pathname.startsWith("/join")) return response;

  const isLogin = request.nextUrl.pathname.startsWith("/login");
  if (!user && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // come back to the page after login (e.g. /command for the กอ.ปภ.); login only accepts same-site paths
    url.search = request.nextUrl.pathname === "/" ? "" : `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }
  if (user && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  return response;
}
