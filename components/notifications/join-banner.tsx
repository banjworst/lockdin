import type { ReactElement } from "react";
import { createClient } from "@/lib/supabase/server";
import { USERNAME_PATTERN } from "@/lib/validation/profile";

/**
 * After tapping a "Ben is Locked In" notification (/dashboard?join=ben): a nudge to start
 * a session of your own from the timer above. Shows nothing for a username you can't see.
 */
export async function JoinBanner({ username }: { username: string | undefined }): Promise<ReactElement | null> {
  if (!username || !USERNAME_PATTERN.test(username)) {
    return null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("display_name").eq("username", username).maybeSingle();
  if (!data) {
    return null;
  }
  return (
    <p
      role="status"
      className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
    >
      <span className="font-semibold">{data.display_name} is Locked In.</span> Pick a goal and press Start above to
      join in.
    </p>
  );
}
