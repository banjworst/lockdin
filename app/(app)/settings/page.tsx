import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { AvatarUploader } from "@/components/settings/avatar-uploader";
import { AvatarProvider } from "@/components/ui/avatar";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";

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
  const avatars = await getAvatarUrls([user.id]);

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
    </>
  );
}
