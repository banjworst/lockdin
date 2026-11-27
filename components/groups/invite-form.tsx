"use client";

import { useActionState, type ReactElement } from "react";
import { inviteByUsername, type InviteState } from "@/app/(app)/groups/[id]/actions";
import { buttonClass } from "@/components/ui/button-styles";

const INITIAL_STATE: InviteState = {};

interface InviteFormProps {
  groupId: string;
}

export function InviteForm({ groupId }: InviteFormProps): ReactElement {
  const [state, formAction, isPending] = useActionState(inviteByUsername, INITIAL_STATE);
  const message = state.fieldErrors?.username ?? state.error;

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <label htmlFor="invite-username" className="text-sm font-medium">
        Invite by username
      </label>
      <div className="flex gap-2">
        <input
          id="invite-username"
          name="username"
          required
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          placeholder="@username"
          // Keep the typed value after an error; clear it after a successful invite.
          key={state.notice ?? "invite"}
          defaultValue={state.notice ? "" : state.values?.username}
          aria-invalid={Boolean(message)}
          aria-describedby="invite-message"
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button type="submit" disabled={isPending} className={buttonClass("primary", "sm")}>
          {isPending ? "Sending…" : "Invite"}
        </button>
      </div>
      <p
        id="invite-message"
        role="status"
        className={message ? "text-sm text-red-600 dark:text-red-400" : "text-sm text-emerald-700 dark:text-emerald-400"}
      >
        {message ?? state.notice ?? ""}
      </p>
    </form>
  );
}
