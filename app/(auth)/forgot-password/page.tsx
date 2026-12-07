import type { Metadata } from "next";
import type { ReactElement } from "react";
import { ForgotPasswordForm } from "@/components/auth/password-reset-forms";

export const metadata: Metadata = { title: "Reset your password · LockdIn" };

export default function ForgotPasswordPage(): ReactElement {
  return (
    <>
      <h1 className="mb-2 text-xl font-semibold">Reset your password</h1>
      <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
        Enter your account&apos;s email and we&apos;ll send you a link to choose a new password.
      </p>
      <ForgotPasswordForm />
    </>
  );
}
