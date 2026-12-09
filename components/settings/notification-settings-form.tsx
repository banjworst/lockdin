"use client";

import { useActionState, type ReactElement } from "react";
import { updateNotificationSettings, type NotificationSettingsState } from "@/app/(app)/notifications/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { hourLabel, type NotificationSettings } from "@/lib/notifications/settings";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const KINDS = [
  { name: "friendLive", label: "When a group mate or friend is Locked In", key: "friendLive" },
  { name: "cheers", label: "When someone cheers your session", key: "cheers" },
  { name: "streakReminder", label: "A reminder at 8 PM if today could break your streak", key: "streakReminder" },
] as const;

/** Which notifications to get, and quiet hours on your own clock. */
export function NotificationSettingsForm({ settings }: { settings: NotificationSettings }): ReactElement {
  const [state, formAction, isPending] = useActionState<NotificationSettingsState, FormData>(
    updateNotificationSettings,
    {},
  );
  const selectClass =
    "rounded-lg border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900";
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormAlert message={state.error} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Notify me</legend>
        {KINDS.map((kind) => (
          <label key={kind.name} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name={kind.name} defaultChecked={settings[kind.key]} className="size-4" />
            {kind.label}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Quiet hours</legend>
        <p className="text-sm text-zinc-500">Nothing is sent in these hours, except your own 2-hour check-in.</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            From
            <select name="quietStart" aria-label="Quiet hours start" defaultValue={settings.quietStart} className={selectClass}>
              {HOURS.map((hour) => (
                <option key={hour} value={hour}>
                  {hourLabel(hour)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            to
            <select name="quietEnd" aria-label="Quiet hours end" defaultValue={settings.quietEnd} className={selectClass}>
              {HOURS.map((hour) => (
                <option key={hour} value={hour}>
                  {hourLabel(hour)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-zinc-500">Pick the same hour twice for no quiet hours.</p>
      </fieldset>
      <div className="flex items-center gap-3">
        <SubmitButton isPending={isPending} pendingLabel="Saving…">
          Save notifications
        </SubmitButton>
        <p role="status" className={state.notice ? "text-sm text-emerald-700 dark:text-emerald-400" : "sr-only"}>
          {state.notice ?? ""}
        </p>
      </div>
    </form>
  );
}
