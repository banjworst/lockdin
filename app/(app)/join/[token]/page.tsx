import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactElement } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { InlineAction } from "@/components/ui/inline-action";
import { getOptionalUser, requireProfile } from "@/lib/auth/session";
import { MAX_GROUP_MEMBERS } from "@/lib/groups/constants";
import { previewInviteLink } from "@/lib/groups/queries";
import { joinWithLink } from "../../groups/actions";
import { PageSkeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Join a group · LockdIn" };

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export default function JoinPage({ params }: PageProps<"/join/[token]">): ReactElement {
  return (
    <div className="w-full max-w-md">
      <Suspense fallback={<PageSkeleton layout="detail" />}>
        <JoinContent params={params} />
      </Suspense>
    </div>
  );
}

async function JoinContent({ params }: { params: Promise<{ token: string }> }): Promise<ReactElement> {
  const { token } = await params;
  const joinPath = `/join/${token}`;

  // Signed-out visitors see nothing about the group until they log in or sign up.
  if (!(await getOptionalUser())) {
    return <SignedOutInvite joinPath={joinPath} />;
  }
  await requireProfile(joinPath);

  const preview = TOKEN_PATTERN.test(token) ? await previewInviteLink(token) : null;
  if (!preview) {
    return (
      <Message
        title="This invite link doesn't work"
        body="It may have been replaced or turned off. Ask the group admin for a new one."
      />
    );
  }
  if (preview.isMember) {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-xl font-semibold">You&apos;re already in {preview.groupName}</h1>
        <Link href={`/groups/${preview.groupId}`} className={buttonClass("primary", "sm")}>
          Open group
        </Link>
      </div>
    );
  }
  if (preview.isExpired) {
    return (
      <Message
        title="This invite link has expired"
        body="Invite links last 24 hours. Ask the group admin for a new one."
      />
    );
  }

  const isFull = preview.memberCount >= MAX_GROUP_MEMBERS;
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">Join {preview.groupName}?</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        {preview.memberCount}/{MAX_GROUP_MEMBERS} members. Members can see each other&apos;s profiles and progress.
      </p>
      {isFull ? (
        <p className="text-zinc-600 dark:text-zinc-400">This group is full.</p>
      ) : (
        <InlineAction action={joinWithLink} fields={{ token }} label="Join group" pendingLabel="Joining…" tone="primary" />
      )}
    </div>
  );
}

function SignedOutInvite({ joinPath }: { joinPath: string }): ReactElement {
  const next = encodeURIComponent(joinPath);
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">You&apos;ve been invited to a group on LockdIn</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Create an account or log in to see the group and join. You&apos;ll come right back here.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href={`/signup?next=${next}`} className={buttonClass("primary", "sm")}>
          Sign up
        </Link>
        <Link href={`/login?next=${next}`} className={buttonClass("secondary", "sm")}>
          Log in
        </Link>
      </div>
    </div>
  );
}

function Message({ title, body }: { title: string; body: string }): ReactElement {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{body}</p>
    </div>
  );
}
