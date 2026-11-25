import type { ReactElement } from "react";
import { connection } from "next/server";
import { checkSupabaseHealth } from "@/lib/supabase/health";

/**
 * Server Component that checks the Supabase connection on every request.
 * Temporary: verifies step 1 locally and on Vercel; remove once auth lands.
 */
export async function SupabaseStatus(): Promise<ReactElement> {
  // Tells Next.js this must run at request time, not be prerendered at build time.
  await connection();
  const health = await checkSupabaseHealth();

  if (health.isOk) {
    return <StatusPill tone="ok" label="Supabase connected" />;
  }
  return <StatusPill tone="error" label={`Supabase not connected: ${health.reason}`} />;
}

type Tone = "ok" | "error" | "pending";

const TONE_CLASSES: Record<Tone, string> = {
  ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  error: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  pending: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
};

interface StatusPillProps {
  tone: Tone;
  label: string;
}

export function StatusPill({ tone, label }: StatusPillProps): ReactElement {
  return (
    <p className={`rounded-full px-4 py-1.5 text-sm font-medium ${TONE_CLASSES[tone]}`}>
      {label}
    </p>
  );
}
