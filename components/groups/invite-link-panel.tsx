"use client";

import { useState, useSyncExternalStore, type ReactElement } from "react";
import { disableInviteLink, resetInviteLink } from "@/app/(app)/groups/[id]/actions";
import { buttonClass } from "@/components/ui/button-styles";
import { InlineAction } from "@/components/ui/inline-action";

const COPIED_RESET_MS = 2000;

function subscribeNoop(): () => void {
  return () => {};
}

function getOrigin(): string {
  return window.location.origin;
}

function getServerOrigin(): string {
  return "";
}

interface InviteLinkPanelProps {
  groupId: string;
  /** Null when there is no link or it has expired. */
  token: string | null;
  /** "Expires in 23 hours", or "Expired" for a link that needs replacing. */
  expiryLabel: string | null;
}

export function InviteLinkPanel({ groupId, token, expiryLabel }: InviteLinkPanelProps): ReactElement {
  // The site address is only known in the browser (localhost, preview, or production).
  const origin = useSyncExternalStore(subscribeNoop, getOrigin, getServerOrigin);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const fields = { groupId };

  if (!token) {
    const hasExpired = expiryLabel === "Expired";
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {hasExpired
            ? "Your invite link expired. Create a new one to keep inviting people."
            : "Anyone with the link can join for 24 hours, up to the member limit."}
        </p>
        <InlineAction
          action={resetInviteLink}
          fields={fields}
          label={hasExpired ? "Create new link" : "Create invite link"}
          pendingLabel="Creating…"
        />
      </div>
    );
  }

  const url = `${origin}/join/${token}`;

  async function copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus("copied");
    } catch {
      // Clipboard access can be blocked by the browser; the link is still selectable.
      setCopyStatus("failed");
    }
    setTimeout(() => setCopyStatus("idle"), COPIED_RESET_MS);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          readOnly
          value={url}
          aria-label="Invite link"
          onFocus={(event) => event.target.select()}
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button type="button" onClick={copyLink} className={buttonClass("primary", "sm")}>
          {copyStatus === "copied" ? "Copied" : "Copy"}
        </button>
      </div>
      {expiryLabel ? <p className="text-sm text-zinc-500">{expiryLabel}</p> : null}
      {copyStatus === "failed" ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          Could not copy automatically. Select the link and copy it.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <InlineAction
          action={resetInviteLink}
          fields={fields}
          label="Replace link"
          confirmLabel="Replace (old link stops working)"
          pendingLabel="Replacing…"
        />
        <InlineAction
          action={disableInviteLink}
          fields={fields}
          label="Turn off link"
          confirmLabel="Turn off"
          pendingLabel="Turning off…"
          tone="danger"
        />
      </div>
    </div>
  );
}
