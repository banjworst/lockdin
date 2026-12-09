import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { CreateGroupForm } from "@/components/groups/create-group-form";
import { requireProfile } from "@/lib/auth/session";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "New group · LockdIn" };

export default function NewGroupPage(): ReactElement {
  return (
    <div className="w-full max-w-md">
      <h1 className="mb-6 text-2xl font-semibold">New group</h1>
      <Suspense fallback={<PageSkeleton layout="form" />}>
        <NewGroupForm />
      </Suspense>
    </div>
  );
}

async function NewGroupForm(): Promise<ReactElement> {
  const { profile } = await requireProfile();
  return <CreateGroupForm ownTimezone={profile.timezone} />;
}
