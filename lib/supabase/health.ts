import { getSupabaseEnv } from "./env";

export type SupabaseHealth = { isOk: true } | { isOk: false; reason: string };

const HEALTH_TIMEOUT_MS = 5000;

/** Pings the Supabase Auth health endpoint to confirm the project URL and key work. */
export async function checkSupabaseHealth(): Promise<SupabaseHealth> {
  let env;
  try {
    env = getSupabaseEnv();
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : "Invalid Supabase settings.";
    return { isOk: false, reason };
  }

  try {
    const response = await fetch(`${env.url}/auth/v1/health`, {
      headers: { apikey: env.publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return { isOk: false, reason: `Supabase responded with HTTP ${response.status}.` };
    }
    return { isOk: true };
  } catch (error: unknown) {
    console.error("Supabase health check failed", error);
    return { isOk: false, reason: "Could not reach Supabase. Check the project URL." };
  }
}
