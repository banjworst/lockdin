import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

const LOGIN_PATH = "/login";
const SIGNED_IN_HOME = "/dashboard";

// Pages anyone can open without signing in.
const PUBLIC_PATHS = new Set(["/", "/login", "/signup", "/check-email", "/forgot-password"]);
// /join/ is public so invite links can greet signed-out visitors with sign-up/log-in.
const PUBLIC_PREFIXES = ["/auth/", "/join/"];
// Pages that make no sense once signed in.
const SIGNED_OUT_ONLY_PATHS = new Set(["/login", "/signup"]);

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** Redirect that keeps any refreshed session cookies the proxy already set. */
function redirectTo(url: URL, sessionResponse: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(url);
  sessionResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

/**
 * Runs before every page request (via proxy.ts):
 * 1. Refreshes the Supabase session cookie if the access token expired.
 * 2. Optimistically redirects signed-out users away from private pages.
 *
 * This is a fast first check only. Pages and Server Actions still verify the user
 * themselves through lib/auth/session.ts.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Do not add code between createServerClient and getClaims: getClaims is what
  // triggers the refresh, and skipping it can sign users out at random.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  if (!isSignedIn && !isPublicPath(pathname)) {
    const loginUrl = new URL(LOGIN_PATH, request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return redirectTo(loginUrl, response);
  }

  if (isSignedIn && SIGNED_OUT_ONLY_PATHS.has(pathname)) {
    return redirectTo(new URL(SIGNED_IN_HOME, request.url), response);
  }

  return response;
}
