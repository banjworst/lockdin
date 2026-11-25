export type SupabaseEnv = {
  url: string;
  publishableKey: string;
};

type RawSupabaseEnv = {
  url: string | undefined;
  publishableKey: string | undefined;
};

const SETUP_HINT = "Copy .env.example to .env.local and fill in your Supabase project values.";

/**
 * Validates raw Supabase settings. Kept separate from getSupabaseEnv so it can be
 * unit-tested without touching process.env.
 */
export function parseSupabaseEnv(raw: RawSupabaseEnv): SupabaseEnv {
  const url = raw.url?.trim();
  const publishableKey = raw.publishableKey?.trim();

  if (!url) {
    throw new Error(`Missing NEXT_PUBLIC_SUPABASE_URL. ${SETUP_HINT}`);
  }
  if (!publishableKey) {
    throw new Error(`Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. ${SETUP_HINT}`);
  }
  if (!URL.canParse(url)) {
    throw new Error(`NEXT_PUBLIC_SUPABASE_URL is not a valid URL: "${url}"`);
  }

  return { url: url.replace(/\/+$/, ""), publishableKey };
}

/**
 * Reads Supabase settings from the environment.
 *
 * NEXT_PUBLIC_* variables must be referenced literally (process.env.NEXT_PUBLIC_X)
 * because Next.js inlines them into the browser bundle at build time by text match.
 */
export function getSupabaseEnv(): SupabaseEnv {
  return parseSupabaseEnv({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}
