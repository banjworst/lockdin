import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

export const metadata: Metadata = { title: "Check your email · LockdIn" };

export default function CheckEmailPage(): ReactElement {
  return (
    <div className="flex flex-col gap-4 text-center">
      <h1 className="text-xl font-semibold">Check your email</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        We sent you a confirmation link. Open it to finish creating your account.
      </p>
      <p className="text-sm text-zinc-500">
        Got more than one email? Only the newest link works. It can take a few minutes to
        arrive, so check your spam folder before signing up again.
      </p>
      <p className="text-sm text-zinc-500">
        Already confirmed?{" "}
        <Link href="/login" className="font-medium text-zinc-900 underline dark:text-zinc-100">
          Log in
        </Link>
      </p>
    </div>
  );
}
