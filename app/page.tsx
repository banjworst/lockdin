import { Suspense } from "react";
import { StatusPill, SupabaseStatus } from "@/components/supabase-status";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-5xl font-bold tracking-tight">LockdIn</h1>
      <p className="max-w-md text-lg text-zinc-600 dark:text-zinc-400">
        Track hours toward your goals and see when friends are locked in.
      </p>
      <Suspense fallback={<StatusPill tone="pending" label="Checking Supabase…" />}>
        <SupabaseStatus />
      </Suspense>
    </main>
  );
}
