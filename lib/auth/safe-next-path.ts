// Backslashes, whitespace, and control characters can be normalized by browsers
// into "//", turning a local path into a redirect to another site.
const UNSAFE_CHARACTERS = /[\\\s\u0000-\u001f\u007f]/;

/**
 * Accepts a post-login redirect target only if it is a path on this site.
 * Blocks open redirects such as "https://evil.com", "//evil.com", or "/\evil.com".
 */
export function safeNextPath(rawNext: string | null | undefined): string | null {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return null;
  }
  if (UNSAFE_CHARACTERS.test(rawNext)) {
    return null;
  }
  return rawNext;
}
