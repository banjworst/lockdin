// Proof-of-work photos (PRD 4.6) live in the private "proofs" bucket at
// <user id>/<session id>-<timestamp>.jpg. A new name per upload means a replaced photo
// never shows from a stale cache. Keep the pattern in sync with set_session_photo
// (supabase/migrations/*_proof_photos.sql).

export const PROOF_BUCKET = "proofs";
/** Photos are shrunk in the browser so the longest side is at most this many pixels. */
export const PROOF_MAX_EDGE_PX = 1600;
/** Signed links last an hour; pages ask for fresh ones each time they load. */
export const PROOF_LINK_SECONDS = 60 * 60;

const STAMP = /^[0-9]{10,16}\.jpg$/;

export function proofPathFor(userId: string, sessionId: string, nowMs: number): string {
  return `${userId}/${sessionId}-${nowMs}.jpg`;
}

/** True only for a file this app would have written for this session, in the user's own folder. */
export function isOwnProofPath(userId: string, sessionId: string, path: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  const prefix = `${sessionId}-`;
  return (
    folder === userId &&
    rest.length === 0 &&
    file !== undefined &&
    file.startsWith(prefix) &&
    STAMP.test(file.slice(prefix.length))
  );
}

export interface Size {
  width: number;
  height: number;
}

/** Scales a size down (never up) so its longest side fits `maxEdge`, keeping its shape. */
export function fitWithin({ width, height }: Size, maxEdge: number): Size {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height };
  }
  const scale = maxEdge / longest;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
