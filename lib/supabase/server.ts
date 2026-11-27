import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSupabaseEnv } from "./env";

/**
 * Supabase client for Server Components, Server Functions, and Route Handlers.
 * Create a new one per request; never share it across requests.
 */
export async function createClient(): Promise<SupabaseClient<Database>> {
  // Supabase compares token expiry with Date.now(). Next.js forbids current-time reads
  // while prerendering (even when cookies are available), so wait for a real request.
  await connection();
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabaseEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components cannot write cookies. This is expected: proxy.ts
          // (added with auth in step 2) refreshes the session cookie on each request.
        }
      },
    },
  });
}
