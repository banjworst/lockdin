// Profile pictures live in the private "avatars" bucket at <user id>/<timestamp>.jpg.
// A new name per upload means a replaced photo never shows from a stale cache.

export const AVATAR_BUCKET = "avatars";
/** Uploads are cropped square and resized to this many pixels a side in the browser. */
export const AVATAR_SIZE_PX = 256;
/** Signed links last an hour; pages ask for fresh ones each time they load. */
export const AVATAR_LINK_SECONDS = 60 * 60;

const OWN_FILE = /^[0-9]{10,16}\.jpg$/;

export function avatarPathFor(userId: string, nowMs: number): string {
  return `${userId}/${nowMs}.jpg`;
}

/** True only for a file this app would have written into the user's own folder. */
export function isOwnAvatarPath(userId: string, path: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  return folder === userId && rest.length === 0 && file !== undefined && OWN_FILE.test(file);
}

/** Up to two initials from a display name: "Ana Lopez" → "AL", "ben" → "B", "" → "?". */
export function initials(displayName: string): string {
  const letters = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => Array.from(word)[0]?.toUpperCase() ?? "");
  if (letters.length === 0) {
    return "?";
  }
  return letters.length === 1 ? letters[0] : `${letters[0]}${letters[letters.length - 1]}`;
}

export interface SquareCrop {
  x: number;
  y: number;
  size: number;
}

/** The largest centered square in an image, so a photo is cropped rather than squashed. */
export function centerSquareCrop(width: number, height: number): SquareCrop {
  const size = Math.min(width, height);
  return { x: Math.floor((width - size) / 2), y: Math.floor((height - size) / 2), size };
}
