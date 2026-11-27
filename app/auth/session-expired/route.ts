import { NextResponse, type NextRequest } from "next/server";
import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/**
 * Clears a session whose account no longer exists (e.g. it was deleted), then shows the
 * login form. A Route Handler, because Server Components cannot write cookies.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  // "local" clears this browser's cookies without calling the Auth server for a user
  // that no longer exists there.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    console.error(`Clearing stale session failed: ${describeError(error)}`);
  }
  return NextResponse.redirect(new URL("/login?error=session_expired", request.url));
}
