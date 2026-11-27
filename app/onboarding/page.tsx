import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type ReactElement } from "react";
import { ProfileForm } from "@/components/onboarding/profile-form";
import { getProfile, requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Set up your profile · LockdIn" };

export default function OnboardingPage(): ReactElement {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="mb-2 text-xl font-semibold">Set up your profile</h1>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
          Only people who share a group with you can see this.
        </p>
        {/* Reads the session, so it renders per request behind a Suspense boundary. */}
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
          <OnboardingGate />
        </Suspense>
      </div>
    </main>
  );
}

/** Shows the form only to signed-in users who do not have a profile yet. */
async function OnboardingGate(): Promise<ReactElement> {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (profile) {
    redirect("/dashboard");
  }
  return <ProfileForm />;
}
