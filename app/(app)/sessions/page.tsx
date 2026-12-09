import type { Metadata } from "next";
import { Suspense, type ReactElement } from "react";
import { OlderSessionsLink, SessionList } from "@/components/sessions/session-list";
import { requireProfile } from "@/lib/auth/session";
import { readCursor, writeCursor } from "@/lib/sessions/format";
import { listUserSessions } from "@/lib/sessions/queries";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "History · LockdIn" };

export default function HistoryPage({ searchParams }: PageProps<"/sessions">): ReactElement {
  return (
    <Suspense fallback={<PageSkeleton layout="list" />}>
      <HistoryContent searchParams={searchParams} />
    </Suspense>
  );
}

/** Every session you've finished, newest first (PRD 4.4). */
async function HistoryContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const [{ user, profile }, query] = await Promise.all([requireProfile("/sessions"), searchParams]);
  const before = readCursor(query.before);
  const page = await listUserSessions(user.id, before);

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">History</h1>
        <p className="text-sm text-zinc-500">Every session you&apos;ve finished. Only you see private goals here.</p>
      </header>
      <SessionList
        sessions={page.sessions}
        timezone={profile.timezone}
        nowMs={page.loadedAtMs}
        emptyMessage={before ? "No older sessions." : "No sessions yet. Pick a goal and press Start."}
      />
      <OlderSessionsLink href={page.next ? `/sessions?before=${encodeURIComponent(writeCursor(page.next))}` : null} />
    </>
  );
}
