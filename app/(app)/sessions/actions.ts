"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/session";
import { describeError } from "@/lib/errors";
import { isOwnProofPath } from "@/lib/proofs/paths";
import { removeProofFiles } from "@/lib/proofs/storage";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation/shared";

// Proof-of-work photos (PRD 4.6). The browser uploads the file straight to the user's
// own folder (storage row-level security confines it there); these actions then attach
// it to the session, replace it, or remove it.

export interface ProofActionResult {
  error?: string;
}

const ATTACH_FAILED = "Could not add your photo. Please try again.";
const REMOVE_FAILED = "Could not remove the photo. Please try again.";

/** Attaches an uploaded photo to one of the user's finished sessions, replacing any earlier one. */
export async function attachProof(sessionId: string, path: string): Promise<ProofActionResult> {
  const { user } = await requireProfile();
  if (!isUuid(sessionId) || !isOwnProofPath(user.id, sessionId, path)) {
    return { error: ATTACH_FAILED };
  }
  const supabase = await createClient();
  const { data: previous, error } = await supabase.rpc("set_session_photo", { p_session_id: sessionId, p_path: path });
  if (error) {
    console.error(`Attaching proof photo failed: ${describeError(error)}`);
    await removeProofFiles([path]);
    return { error: ATTACH_FAILED };
  }
  if (previous && previous !== path) {
    await removeProofFiles([previous]);
  }
  revalidatePath("/", "layout");
  return {};
}

/** Takes the photo off a session and deletes the file. */
export async function removeProof(sessionId: string): Promise<ProofActionResult> {
  await requireProfile();
  if (!isUuid(sessionId)) {
    return { error: REMOVE_FAILED };
  }
  const supabase = await createClient();
  const { data: previous, error } = await supabase.rpc("set_session_photo", { p_session_id: sessionId });
  if (error) {
    console.error(`Removing proof photo failed: ${describeError(error)}`);
    return { error: REMOVE_FAILED };
  }
  if (previous) {
    await removeProofFiles([previous]);
  }
  revalidatePath("/", "layout");
  return {};
}
