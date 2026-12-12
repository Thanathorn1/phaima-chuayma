"use client";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { createClient } from "@/utils/supabase/client";

/** Sign out of Supabase, then go to /login and refresh so the proxy sees the cleared cookies. */
export function useLogout(): () => Promise<void> {
  const router = useRouter();
  return useCallback(async () => {
    try {
      await createClient().auth.signOut();
    } finally {
      // go to /login even if the network call failed: the browser session is cleared locally either way
      router.replace("/login");
      router.refresh();
    }
  }, [router]);
}
