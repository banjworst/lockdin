"use client";

import { useActionState, useState, useTransition, type ReactElement } from "react";
import { blockUser, reportUser, type ReportState } from "@/app/(app)/safety/actions";
import { buttonClass } from "@/components/ui/button-styles";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { REPORT_DETAILS_MAX_LENGTH, REPORT_REASON_LABELS, REPORT_REASONS } from "@/lib/safety/constants";

interface ReportBlockMenuProps {
  userId: string;
  displayName: string;
  /** The session the report is about, if any (its photo or the session itself). */
  sessionId?: string;
}

/**
 * Report someone or block them (app store rules for anything people post). Tucked
 * behind a quiet "Report or block" toggle so it never crowds the page.
 */
export function ReportBlockMenu({ userId, displayName, sessionId }: ReportBlockMenuProps): ReactElement {
  const [state, formAction, isPending] = useActionState<ReportState, FormData>(reportUser, {});
  const [isConfirmingBlock, setIsConfirmingBlock] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [isBlocking, startBlocking] = useTransition();

  function onBlock(): void {
    if (!isConfirmingBlock) {
      setIsConfirmingBlock(true);
      return;
    }
    startBlocking(async () => {
      const result = await blockUser(userId);
      if (result.error) {
        setBlockError(result.error);
        return;
      }
      setIsBlocked(true);
    });
  }

  return (
    <details className="group rounded-xl border border-zinc-200 dark:border-zinc-800">
      <summary className="cursor-pointer list-none px-4 py-3 text-sm text-zinc-600 select-none dark:text-zinc-400">
        Report or block {displayName}
      </summary>
      <div className="flex flex-col gap-6 border-t border-zinc-200 p-4 dark:border-zinc-800">
        {state.notice ? (
          <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
            {state.notice}
          </p>
        ) : (
          <form action={formAction} className="flex flex-col gap-3">
            <input type="hidden" name="userId" value={userId} />
            {sessionId ? <input type="hidden" name="sessionId" value={sessionId} /> : null}
            <FormAlert message={state.error} />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">What&apos;s wrong?</legend>
              {REPORT_REASONS.map((reason) => (
                <label key={reason} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="reason" value={reason} defaultChecked={state.values?.reason === reason} />
                  {REPORT_REASON_LABELS[reason]}
                </label>
              ))}
              {state.fieldErrors?.reason ? (
                <p className="text-sm text-red-600 dark:text-red-400">{state.fieldErrors.reason}</p>
              ) : null}
            </fieldset>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Anything else? (optional)</span>
              <textarea
                name="details"
                rows={3}
                maxLength={REPORT_DETAILS_MAX_LENGTH}
                defaultValue={state.values?.details}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
              />
            </label>
            <div>
              <SubmitButton isPending={isPending} pendingLabel="Sending…">
                Send report
              </SubmitButton>
            </div>
          </form>
        )}

        <div className="flex flex-col gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          {isBlocked ? (
            <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
              You blocked {displayName}. Undo this in Settings.
            </p>
          ) : (
            <>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Blocking hides their photos and cheers from you, and stops their friend requests, invites, and
                cheers. They aren&apos;t told.
              </p>
              <div>
                <button type="button" onClick={onBlock} disabled={isBlocking} className={buttonClass("danger", "sm")}>
                  {isBlocking ? "Blocking…" : isConfirmingBlock ? `Yes, block ${displayName}` : `Block ${displayName}`}
                </button>
              </div>
              {blockError ? (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {blockError}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </details>
  );
}
