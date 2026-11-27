"use client";

import { useActionState, useState, type ReactElement } from "react";
import type { FormState } from "@/lib/auth/form-state";
import { buttonClass, type ButtonTone } from "./button-styles";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

interface InlineActionProps {
  action: Action;
  /** Hidden fields sent with the action, e.g. { groupId }. */
  fields: Record<string, string>;
  label: string;
  pendingLabel: string;
  tone?: ButtonTone;
  /** When set, the first click asks for confirmation with this text before acting. */
  confirmLabel?: string;
}

const INITIAL_STATE: FormState = {};

/** A one-button form for a Server Action, with its error shown beside it. */
export function InlineAction({
  action,
  fields,
  label,
  pendingLabel,
  tone = "secondary",
  confirmLabel,
}: InlineActionProps): ReactElement {
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);
  const [isConfirming, setIsConfirming] = useState(false);
  const needsConfirm = Boolean(confirmLabel) && !isConfirming;

  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {/* Distinct keys make React swap in a new element. Reusing the clicked button and
            switching it to type="submit" mid-click would submit the form on that same click,
            skipping the confirmation. */}
        {needsConfirm ? (
          <button key="ask" type="button" onClick={() => setIsConfirming(true)} className={buttonClass(tone, "sm")}>
            {label}
          </button>
        ) : (
          <button key="submit" type="submit" disabled={isPending} className={buttonClass(tone, "sm")}>
            {isPending ? pendingLabel : (confirmLabel ?? label)}
          </button>
        )}
        {isConfirming && !isPending ? (
          <button type="button" onClick={() => setIsConfirming(false)} className={buttonClass("quiet")}>
            Cancel
          </button>
        ) : null}
      </div>
      {state.error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
