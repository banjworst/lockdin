/**
 * Turns an error into a one-line string for server logs, e.g.
 * "code=over_email_send_rate_limit status=429 message=email rate limit exceeded".
 * Logging plain strings matters: some log sinks (including the Next.js dev log)
 * print objects as "{}".
 */
export function describeError(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }
  if (typeof error !== "object" || error === null) {
    return String(error);
  }

  const record = error as Record<string, unknown>;
  const parts = ["code", "status", "message"]
    .filter((key) => record[key] !== undefined && record[key] !== null && record[key] !== "")
    .map((key) => `${key}=${String(record[key])}`);

  return parts.length > 0 ? parts.join(" ") : "unknown error";
}
