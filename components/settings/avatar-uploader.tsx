"use client";

import { useRef, useState, useTransition, type ChangeEvent, type ReactElement } from "react";
import { discardUpload, removeAvatar, saveAvatar } from "@/app/(app)/settings/actions";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button-styles";
import { AVATAR_BUCKET, AVATAR_SIZE_PX, avatarPathFor, centerSquareCrop } from "@/lib/avatars/paths";
import { createClient } from "@/lib/supabase/client";

interface AvatarUploaderProps {
  userId: string;
  displayName: string;
  hasPhoto: boolean;
}

const JPEG_QUALITY = 0.85;
/** Phones can hand over very large photos; refuse anything bigger before decoding it. */
const MAX_PICK_BYTES = 20 * 1024 * 1024;

/** Crops the picked image to a centered square and shrinks it, so uploads stay small. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const crop = centerSquareCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE_PX;
  canvas.height = AVATAR_SIZE_PX;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("No canvas");
  }
  context.drawImage(bitmap, crop.x, crop.y, crop.size, crop.size, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed"))), "image/jpeg", JPEG_QUALITY);
  });
}

/** Pick a photo, see it at once, and save it; or remove it to go back to initials. */
export function AvatarUploader({ userId, displayName, hasPhoto }: AvatarUploaderProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onPick(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/") || file.size > MAX_PICK_BYTES) {
      setError("Pick an image file under 20 MB.");
      return;
    }
    setError(null);
    startTransition(async () => {
      let blob: Blob;
      try {
        blob = await toSquareJpeg(file);
      } catch {
        setError("That image couldn't be read. Try a JPEG or PNG.");
        return;
      }
      const localUrl = URL.createObjectURL(blob);
      setPreview(localUrl);
      const path = avatarPathFor(userId, Date.now());
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (uploadError) {
        setPreview(null);
        setError("Could not upload your photo. Please try again.");
        return;
      }
      const result = await saveAvatar(path);
      if (result.error) {
        await discardUpload(path);
        setPreview(null);
        setError(result.error);
      }
    });
  }

  function onRemove(): void {
    setError(null);
    startTransition(async () => {
      const result = await removeAvatar();
      if (result.error) {
        setError(result.error);
      } else {
        setPreview(null);
      }
    });
  }

  const showsPhoto = hasPhoto || preview !== null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <Avatar userId={userId} displayName={displayName} size="lg" src={preview ?? undefined} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => inputRef.current?.click()}
            className={buttonClass("secondary", "sm")}
          >
            {isPending ? "Saving…" : showsPhoto ? "Change photo" : "Upload photo"}
          </button>
          {showsPhoto ? (
            <button type="button" disabled={isPending} onClick={onRemove} className={buttonClass("quiet")}>
              Remove photo
            </button>
          ) : null}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic"
        onChange={onPick}
        className="sr-only"
        aria-label="Choose a profile photo"
        tabIndex={-1}
      />
      <p className="text-sm text-zinc-500">
        Shown to your group mates and friends, never to strangers. We crop it to a square.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
