import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Sign up · LockdIn" };

export default function SignUpPage(): ReactElement {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Create your account</h1>
      <Suspense>
        <AuthForm mode="signup" />
      </Suspense>
    </>
  );
}
