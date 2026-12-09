"use client";

import { useRef, useState, useTransition, type ChangeEvent, type ReactElement } from "react";
import { attachProof, removeProof } from "@/app/(app)/sessions/actions";
import { buttonClass } from "@/components/ui/button-styles";
import { fitWithin, PROOF_BUCKET, PROOF_MAX_EDGE_PX, proofPathFor } from "@/lib/proofs/paths";
import { createClient } from "@/lib/supabase/client";

interface ProofUploaderProps {
  userId: string;
  sessionId: string;
  /** Signed link to the photo already attached, if any. */
  photoUrl: string | null;
  /** Called once a photo is attached (e.g. to close a sheet). */
  onAttached?: () => void;
}

const JPEG_QUALITY = 0.85;
/** Phones can hand over very large photos; refuse anything bigger before decoding it. */
const MAX_PICK_BYTES = 25 * 1024 * 1024;

/** Shrinks the picked image so its longest side fits, as a JPEG. */
async function toProofJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = fitWithin({ width: bitmap.width, height: bitmap.height }, PROOF_MAX_EDGE_PX);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("No canvas");
  }
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed"))), "image/jpeg", JPEG_QUALITY);
  });
}

/**
 * Optional proof-of-work photo for a finished session (PRD 4.6). On phones the picker
 * offers the camera first. Only the group the session was logged to can see it.
 */
export function ProofUploader({ userId, sessionId, photoUrl, onAttached }: ProofUploaderProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const shown = preview ?? photoUrl;

  function onPick(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/") || file.size > MAX_PICK_BYTES) {
      setError("Pick an image file under 25 MB.");
      return;
    }
    setError(null);
    startTransition(async () => {
      let blob: Blob;
      try {
        blob = await toProofJpeg(file);
      } catch {
        setError("That image couldn't be read. Try another one.");
        return;
      }
      const localUrl = URL.createObjectURL(blob);
      setPreview(localUrl);
      const path = proofPathFor(userId, sessionId, Date.now());
      const { error: uploadError } = await createClient()
        .storage.from(PROOF_BUCKET)
        .upload(path, blob, { contentType: "image/jpeg" });
      if (uploadError) {
        setPreview(null);
        setError("Could not upload your photo. Please try again.");
        return;
      }
      const result = await attachProof(sessionId, path);
      if (result.error) {
        setPreview(null);
        setError(result.error);
        return;
      }
      onAttached?.();
    });
  }

  function onRemove(): void {
    setError(null);
    startTransition(async () => {
      const result = await removeProof(sessionId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setPreview(null);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {shown ? (
        // Signed links change on every load, so next/image's cache would not help here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={shown}
          alt="Proof-of-work photo"
          className="max-h-80 w-full rounded-xl border border-zinc-200 object-cover dark:border-zinc-800"
        />
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onPick}
        // The button below is the control; this input only opens the picker.
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isPending}
          className={buttonClass(shown ? "secondary" : "primary", "md")}
        >
          {isPending ? "Saving…" : shown ? "Replace photo" : "Add proof photo"}
        </button>
        {shown && !isPending ? (
          <button type="button" onClick={onRemove} className="text-sm text-zinc-600 underline dark:text-zinc-400">
            Remove photo
          </button>
        ) : null}
      </div>
      <p className="text-xs text-zinc-500">Only the group this session counts toward can see it.</p>
      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
