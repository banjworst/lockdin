import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import Link from "next/link";
import {
  DeleteAccountForm,
  PasswordChangeForm,
  ProfileSettingsForm,
  WeeklyTargetForm,
} from "@/components/settings/account-forms";
import { AvatarUploader } from "@/components/settings/avatar-uploader";
import { PushToggle } from "@/components/settings/push-toggle";
import { AvatarProvider } from "@/components/ui/avatar";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { getMyWeeklyTargetHours } from "@/lib/progress/queries";

export const metadata: Metadata = { title: "Settings · LockdIn" };

export default function SettingsPage(): ReactElement {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent(): Promise<ReactElement> {
  const { user, profile } = await requireProfile("/settings");
  const [avatars, weeklyTargetHours] = await Promise.all([getAvatarUrls([user.id]), getMyWeeklyTargetHours(user.id)]);

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-zinc-500">
          {profile.displayName} · @{profile.username}
        </p>
      </header>
      <section aria-labelledby="photo-heading" className="flex flex-col gap-3">
        <h2 id="photo-heading" className="font-semibold">
          Profile photo
        </h2>
        <AvatarProvider urls={avatars}>
          <AvatarUploader userId={user.id} displayName={profile.displayName} hasPhoto={user.id in avatars} />
        </AvatarProvider>
      </section>

      <section aria-labelledby="profile-heading" className="flex flex-col gap-3">
        <h2 id="profile-heading" className="font-semibold">
          Profile
        </h2>
        <ProfileSettingsForm displayName={profile.displayName} timezone={profile.timezone} />
      </section>

      <section aria-labelledby="weekly-target-heading" className="flex flex-col gap-3">
        <h2 id="weekly-target-heading" className="font-semibold">
          Weekly target
        </h2>
        <WeeklyTargetForm targetHours={weeklyTargetHours} />
      </section>

      <section aria-labelledby="security-heading" className="flex flex-col gap-3">
        <h2 id="security-heading" className="font-semibold">
          Security
        </h2>
        <PasswordChangeForm />
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Forgot your current password?{" "}
          <Link href="/forgot-password" className="font-medium underline">
            Reset it by email
          </Link>
          .
        </p>
      </section>

      <section aria-labelledby="notifications-heading" className="flex flex-col gap-3">
        <h2 id="notifications-heading" className="font-semibold">
          Notifications
        </h2>
        <PushToggle />
      </section>

      <section aria-labelledby="danger-heading" className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 id="danger-heading" className="font-semibold text-red-700 dark:text-red-400">
          Danger zone
        </h2>
        <DeleteAccountForm username={profile.username} />
      </section>
    </>
  );
}
