import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type ReactElement } from "react";
import { signOut } from "@/app/(auth)/actions";
import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { ProfileForm } from "@/components/onboarding/profile-form";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { getProfile, requireExistingAccount, requireUser } from "@/lib/auth/session";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Set up your profile · LockdIn" };

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">): ReactElement {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <OnboardingSteps current={1} />
        <h1 className="mb-2 text-xl font-semibold">Set up your profile</h1>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
          Only people who share a group with you can see this.
        </p>
        {/* Reads the session and URL, so it renders per request behind a Suspense boundary. */}
        <Suspense fallback={<PageSkeleton layout="form" />}>
          <OnboardingGate searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

interface OnboardingGateProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Shows the form only to signed-in users whose account exists and has no profile yet. */
async function OnboardingGate({ searchParams }: OnboardingGateProps): Promise<ReactElement> {
  const rawNext = (await searchParams).next;
  const nextPath = safeNextPath(typeof rawNext === "string" ? rawNext : null) ?? undefined;
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (profile) {
    redirect(nextPath ?? "/dashboard");
  }
  await requireExistingAccount();

  return (
    <>
      <ProfileForm nextPath={nextPath} />
      <form action={signOut} className="mt-6 text-center text-sm text-zinc-500">
        {user.email ? <>Signed in as {user.email}. </> : null}
        <button type="submit" className="font-medium text-zinc-900 underline dark:text-zinc-100">
          Not you? Sign out
        </button>
      </form>
    </>
  );
}
