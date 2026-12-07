import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { AVATAR_BUCKET, AVATAR_LINK_SECONDS } from "./paths";

/** Signed photo links by user id; anyone without a photo (or hidden from the viewer) is absent. */
export type AvatarUrls = Record<string, string>;

/**
 * Short-lived signed links to the profile pictures of the given users. Runs as the
 * viewer: profiles and storage row-level security decide whose photos come back, so a
 * stranger's never does. A failure only costs the photos (initials show instead), never
 * the page, so it is logged rather than thrown.
 */
export async function getAvatarUrls(userIds: string[]): Promise<AvatarUrls> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) {
    return {};
  }
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("profiles")
    .select("id, avatar_path")
    .in("id", ids)
    .not("avatar_path", "is", null);
  if (error) {
    console.error(`Loading avatars failed: ${describeError(error)}`);
    return {};
  }
  const withPhoto = rows.filter((row): row is { id: string; avatar_path: string } => row.avatar_path !== null);
  if (withPhoto.length === 0) {
    return {};
  }

  const { data: signed, error: signError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .createSignedUrls(
      withPhoto.map((row) => row.avatar_path),
      AVATAR_LINK_SECONDS,
    );
  if (signError) {
    console.error(`Signing avatar links failed: ${describeError(signError)}`);
    return {};
  }
  const urlByPath = new Map(signed.filter((entry) => !entry.error).map((entry) => [entry.path, entry.signedUrl]));
  return Object.fromEntries(
    withPhoto.flatMap((row) => {
      const url = urlByPath.get(row.avatar_path);
      return url ? [[row.id, url]] : [];
    }),
  );
}
