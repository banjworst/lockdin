"use client";

import { useState, type ReactElement } from "react";
import { removeMember, setMemberRole } from "@/app/(app)/groups/[id]/actions";
import { LiveStatusPill } from "@/components/timer/live-status";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button-styles";
import { InlineAction } from "@/components/ui/inline-action";
import type { GroupMember } from "@/lib/groups/queries";

interface MemberListProps {
  groupId: string;
  members: GroupMember[];
  currentUserId: string;
  isAdmin: boolean;
}

/**
 * The group's members with their live status, under the "Members" heading. Admins see a
 * Manage button; only while it is on do rows show Make admin and Remove, so those are
 * never one stray tap away.
 */
export function MemberList({ groupId, members, currentUserId, isAdmin }: MemberListProps): ReactElement {
  const [isManaging, setIsManaging] = useState(false);
  const canManage = isAdmin && members.some((member) => member.userId !== currentUserId);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 id="members-heading" className="font-semibold">
          Members
        </h2>
        {canManage ? (
          <button
            type="button"
            aria-pressed={isManaging}
            onClick={() => setIsManaging((current) => !current)}
            className={buttonClass("secondary", "sm")}
          >
            {isManaging ? "Done" : "Manage"}
          </button>
        ) : null}
      </div>
      <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {members.map((member) => {
          const isMe = member.userId === currentUserId;
          return (
            <li key={member.userId} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-3">
                <Avatar userId={member.userId} displayName={member.displayName} />
                <div>
                  <p className="font-medium">
                    {member.displayName}
                    {isMe ? <span className="font-normal text-zinc-500"> (you)</span> : null}
                  </p>
                  <p className="text-sm text-zinc-500">
                    @{member.username}
                    {member.role === "admin" ? " · Admin" : ""}
                  </p>
                </div>
                <LiveStatusPill userId={member.userId} showDuration />
              </div>
              {isManaging && !isMe ? <MemberActions groupId={groupId} member={member} /> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function MemberActions({ groupId, member }: { groupId: string; member: GroupMember }): ReactElement {
  const fields = { groupId, userId: member.userId };
  return (
    <div className="flex flex-wrap gap-2">
      {member.role === "member" ? (
        <InlineAction action={setMemberRole} fields={{ ...fields, role: "admin" }} label="Make admin" pendingLabel="Saving…" />
      ) : (
        <InlineAction
          action={setMemberRole}
          fields={{ ...fields, role: "member" }}
          label="Remove admin"
          pendingLabel="Saving…"
        />
      )}
      <InlineAction
        action={removeMember}
        fields={fields}
        label="Remove"
        confirmLabel={`Remove ${member.displayName}`}
        pendingLabel="Removing…"
        tone="danger"
      />
    </div>
  );
}
