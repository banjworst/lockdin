import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Log in · LockdIn" };

export default function LoginPage(): ReactElement {
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Log in</h1>
      {/* The form reads the URL (?next=, ?error=), which is only known per request. */}
      <Suspense>
        <AuthForm mode="login" />
      </Suspense>
    </>
  );
}
