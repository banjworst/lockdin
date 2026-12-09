import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactElement } from "react";
import { OlderSessionsLink, SessionList } from "@/components/sessions/session-list";
import { AvatarProvider } from "@/components/ui/avatar";
import { requireProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";
import { getGroupDetail } from "@/lib/groups/queries";
import { readCursor, writeCursor } from "@/lib/sessions/format";
import { listGroupSessions } from "@/lib/sessions/queries";
import { isUuid } from "@/lib/validation/shared";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Group sessions · LockdIn" };

export default function GroupSessionsPage({ params, searchParams }: PageProps<"/groups/[id]/sessions">): ReactElement {
  return (
    <Suspense fallback={<PageSkeleton layout="list" />}>
      <GroupSessionsContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Every finished session on the goals this group shows, newest first (PRD 4.4). */
async function GroupSessionsContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { user, profile } = await requireProfile();
  // Non-members get the same 404 as a group that does not exist, so nothing leaks.
  const group = isUuid(id) ? await getGroupDetail(id, user.id) : null;
  if (!group) {
    notFound();
  }
  const before = readCursor(query.before);
  const page = await listGroupSessions(group.id, before);
  const avatars = await getAvatarUrls(page.sessions.map((session) => session.userId));
  const basePath = `/groups/${group.id}/sessions`;

  return (
    <AvatarProvider urls={avatars}>
      <Link href={`/groups/${group.id}`} className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
        ← {group.name}
      </Link>
      <header>
        <h1 className="text-2xl font-semibold">Sessions</h1>
        <p className="text-sm text-zinc-500">
          {group.goalMode === "common"
            ? "Everyone's sessions on the group's goal."
            : "Members' sessions on goals shared to this group."}
        </p>
      </header>
      <SessionList
        sessions={page.sessions.map((session) => ({
          ...session,
          personName: session.userId === user.id ? "You" : session.displayName,
          person: { userId: session.userId, displayName: session.displayName },
        }))}
        timezone={profile.timezone}
        nowMs={page.loadedAtMs}
        emptyMessage={before ? "No older sessions." : "No sessions yet."}
      />
      <OlderSessionsLink href={page.next ? `${basePath}?before=${encodeURIComponent(writeCursor(page.next))}` : null} />
    </AvatarProvider>
  );
}
