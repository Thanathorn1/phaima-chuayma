import type { NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // data/: public static files (e.g. data/doh-cameras.json, the public DOH camera list) need no login
  // api/mission-location: crew GPS from the mission link (the link token is the credential, checked in the DB)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|data/|api/mission-location|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
