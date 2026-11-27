import type { ReactElement } from "react";
import { cancelInvite } from "@/app/(app)/groups/[id]/actions";
import { InlineAction } from "@/components/ui/inline-action";
import { MAX_GROUP_MEMBERS } from "@/lib/groups/constants";
import { describeLinkExpiry } from "@/lib/groups/link-expiry";
import { getInviteLink, listPendingInvites } from "@/lib/groups/queries";
import { InviteForm } from "./invite-form";
import { InviteLinkPanel } from "./invite-link-panel";

interface AdminToolsProps {
  groupId: string;
  memberCount: number;
}

/** Invite tools, shown only to group admins (the database enforces this too). */
export async function AdminTools({ groupId, memberCount }: AdminToolsProps): Promise<ReactElement> {
  const [pendingInvites, inviteLink] = await Promise.all([
    listPendingInvites(groupId),
    getInviteLink(groupId),
  ]);
  // Safe to read the clock here: the queries above already made this render request-time.
  const expiry = inviteLink ? describeLinkExpiry(inviteLink.expiresAt, new Date()) : null;
  const isFull = memberCount >= MAX_GROUP_MEMBERS;

  return (
    <section aria-labelledby="invite-heading" className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 id="invite-heading" className="font-semibold">
        Invite people
      </h2>
      {isFull ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          This group is full ({MAX_GROUP_MEMBERS} members). Remove someone to invite more.
        </p>
      ) : (
        <InviteForm groupId={groupId} />
      )}

      {pendingInvites.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Waiting to accept</h3>
          <ul className="flex flex-col gap-2">
            {pendingInvites.map((invite) => (
              <li key={invite.inviteId} className="flex items-center justify-between gap-3 text-sm">
                <span>@{invite.username}</span>
                <InlineAction
                  action={cancelInvite}
                  fields={{ inviteId: invite.inviteId }}
                  label="Cancel"
                  pendingLabel="Cancelling…"
                  tone="quiet"
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Invite link</h3>
        <InviteLinkPanel
          groupId={groupId}
          token={inviteLink && !expiry?.isExpired ? inviteLink.token : null}
          expiryLabel={expiry?.label ?? null}
        />
      </div>
    </section>
  );
}
