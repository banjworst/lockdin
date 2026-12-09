import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { PROOF_BUCKET, PROOF_LINK_SECONDS } from "./paths";

// Server-side proof photo storage, run as the signed-in user: storage row-level security
// decides which photos they can sign links for and which files they can delete (their own).

/** A short-lived link to a proof photo, or null if the viewer can't see it (or it failed). */
export async function getProofUrl(path: string | null): Promise<string | null> {
  if (!path) {
    return null;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(path, PROOF_LINK_SECONDS);
  if (error) {
    // Not allowed reads the same as missing; only the photo is lost, never the page.
    return null;
  }
  return data.signedUrl;
}

/** Signed links for several photos at once, by path. Ones the viewer can't see are absent. */
export async function getProofUrls(paths: readonly string[]): Promise<ReadonlyMap<string, string>> {
  const unique = [...new Set(paths)];
  if (unique.length === 0) {
    return new Map();
  }
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrls(unique, PROOF_LINK_SECONDS);
  if (error) {
    console.error(`Signing proof links failed: ${describeError(error)}`);
    return new Map();
  }
  return new Map(
    data.flatMap((entry) => (!entry.error && entry.path && entry.signedUrl ? [[entry.path, entry.signedUrl] as const] : [])),
  );
}

/** Deletes the user's own proof files. A leftover file only costs storage, so failures are logged. */
export async function removeProofFiles(paths: readonly string[]): Promise<void> {
  if (paths.length === 0) {
    return;
  }
  const supabase = await createClient();
  const { error } = await supabase.storage.from(PROOF_BUCKET).remove([...paths]);
  if (error) {
    console.error(`Deleting proof photos failed: ${describeError(error)}`);
  }
}

const LIST_PAGE = 1000;

/**
 * Deletes every file in the user's proofs folder (account deletion). Returns false if
 * listing or deleting failed, so the caller can stop before deleting the account.
 */
export async function removeAllProofsOf(userId: string): Promise<boolean> {
  const supabase = await createClient();
  for (;;) {
    const { data: files, error } = await supabase.storage.from(PROOF_BUCKET).list(userId, { limit: LIST_PAGE });
    if (error) {
      console.error(`Listing proof photos failed: ${describeError(error)}`);
      return false;
    }
    if (files.length === 0) {
      return true;
    }
    const { error: removeError } = await supabase.storage
      .from(PROOF_BUCKET)
      .remove(files.map((file) => `${userId}/${file.name}`));
    if (removeError) {
      console.error(`Removing proof photos failed: ${describeError(removeError)}`);
      return false;
    }
    if (files.length < LIST_PAGE) {
      return true;
    }
  }
}
