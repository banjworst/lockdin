import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { NewPasswordForm } from "@/components/auth/password-reset-forms";
import { requireUser } from "@/lib/auth/session";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Choose a new password · LockdIn" };

/** Where the reset email link lands; the link has already signed the person in. */
export default function ResetPasswordPage(): ReactElement {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Choose a new password</h1>
      <Suspense fallback={<PageSkeleton layout="form" />}>
        <SignedInForm />
      </Suspense>
    </>
  );
}

async function SignedInForm(): Promise<ReactElement> {
  await requireUser();
  return <NewPasswordForm />;
}
