import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactElement } from "react";
import { MuteToggle } from "@/components/notifications/mute-toggle";
import { ReactionBar } from "@/components/reactions/reaction-bar";
import { ReportBlockMenu } from "@/components/reactions/report-block-menu";
import { ProofUploader } from "@/components/sessions/proof-uploader";
import { requireProfile } from "@/lib/auth/session";
import { formatDuration } from "@/lib/goals/format";
import { buildTimeline, endReasonLabel, formatFullDate, formatTime, type TimelineSegment } from "@/lib/sessions/format";
import { isMuted } from "@/lib/notifications/queries";
import { getProofUrl } from "@/lib/proofs/storage";
import { EMPTY_REACTIONS } from "@/lib/reactions/constants";
import { getReactions } from "@/lib/reactions/queries";
import { getSessionDetail } from "@/lib/sessions/queries";
import { isUuid } from "@/lib/validation/shared";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Session · LockdIn" };

export default function SessionPage({ params }: PageProps<"/sessions/[id]">): ReactElement {
  return (
    <Suspense fallback={<PageSkeleton layout="detail" />}>
      <SessionContent params={params} />
    </Suspense>
  );
}

/** One finished session: when it ran, how long it counted, and where it paused. */
async function SessionContent({ params }: { params: Promise<{ id: string }> }): Promise<ReactElement> {
  const { id } = await params;
  const { user, profile } = await requireProfile();
  // Sessions you can't see get the same 404 as ones that don't exist.
  const session = isUuid(id) ? await getSessionDetail(id, user.id) : null;
  if (!session) {
    notFound();
  }
  const [photoUrl, reactions, muted] = await Promise.all([
    getProofUrl(session.photoPath),
    getReactions([session.id], user.id),
    session.isMine ? Promise.resolve(false) : isMuted(user.id, session.userId),
  ]);
  const timezone = profile.timezone;
  const timeline = buildTimeline(session.stretches);
  const pauses = timeline.filter((segment) => segment.kind === "paused").length;

  return (
    <>
      {session.isMine ? (
        <Link href="/sessions" className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
          ← History
        </Link>
      ) : null}
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">
          {session.goalTitle ?? "A group goal you left"}
          {session.groupName ? <span className="font-normal text-zinc-500"> · {session.groupName}</span> : null}
        </h1>
        <p className="text-sm text-zinc-500">
          {session.isMine ? "You" : `${session.displayName} (@${session.username})`} ·{" "}
          {formatFullDate(session.startedAt, timezone)}
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-4 rounded-xl border border-zinc-200 p-4 sm:grid-cols-3 dark:border-zinc-800">
        <div>
          <dt className="text-sm text-zinc-500">Time logged</dt>
          <dd className="font-mono text-xl tabular-nums">{formatDuration(session.durationSeconds)}</dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500">Started – ended</dt>
          <dd>
            {formatTime(session.startedAt, timezone)} – {formatTime(session.endedAt, timezone)}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500">Check-in pauses</dt>
          <dd>{pauses}</dd>
        </div>
      </dl>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{endReasonLabel(session.endReason)}.</p>

      <ReactionBar sessionId={session.id} summary={reactions.get(session.id) ?? EMPTY_REACTIONS} canReact={!session.isMine} />

      {session.isMine ? (
        <section aria-labelledby="proof-heading" className="flex flex-col gap-3">
          <h2 id="proof-heading" className="font-semibold">
            Proof photo
          </h2>
          <ProofUploader userId={user.id} sessionId={session.id} photoUrl={photoUrl} />
        </section>
      ) : photoUrl ? (
        <section aria-labelledby="proof-heading" className="flex flex-col gap-3">
          <h2 id="proof-heading" className="font-semibold">
            Proof photo
          </h2>
          {/* A plain img: signed links change every load, so the image optimizer's cache wouldn't help. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={`Proof-of-work photo from ${session.displayName}`}
            className="max-h-[32rem] w-full rounded-xl border border-zinc-200 object-cover dark:border-zinc-800"
          />
        </section>
      ) : null}

      {timeline.length > 0 ? (
        <section aria-labelledby="timeline-heading" className="flex flex-col gap-3">
          <h2 id="timeline-heading" className="font-semibold">
            Timeline
          </h2>
          <ol className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {timeline.map((segment) => (
              <TimelineRow key={segment.startedAt + segment.kind} segment={segment} timezone={timezone} />
            ))}
          </ol>
        </section>
      ) : null}

      {session.isMine ? null : (
        <>
          <MuteToggle userId={session.userId} displayName={session.displayName} isMuted={muted} />
          <ReportBlockMenu userId={session.userId} displayName={session.displayName} sessionId={session.id} />
        </>
      )}
    </>
  );
}

function TimelineRow({ segment, timezone }: { segment: TimelineSegment; timezone: string }): ReactElement {
  const isPause = segment.kind === "paused";
  return (
    <li className="flex items-center justify-between gap-3 p-3">
      <span className="flex min-w-0 flex-col">
        <span className={isPause ? "text-zinc-500" : undefined}>
          {isPause ? "Paused at “Still Lockd In?”" : "Locked In"}
        </span>
        <span className="text-sm text-zinc-500">
          {formatTime(segment.startedAt, timezone)} – {formatTime(segment.endedAt, timezone)}
        </span>
      </span>
      <span className={`shrink-0 font-mono text-sm tabular-nums ${isPause ? "text-zinc-400" : ""}`}>
        {isPause ? "not counted" : formatDuration(segment.seconds)}
      </span>
    </li>
  );
}
