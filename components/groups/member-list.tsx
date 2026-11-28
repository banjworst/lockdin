import type { ReactElement } from "react";
import { removeMember, setMemberRole } from "@/app/(app)/groups/[id]/actions";
import { LiveStatusPill } from "@/components/timer/live-status";
import { InlineAction } from "@/components/ui/inline-action";
import type { GroupMember } from "@/lib/groups/queries";

interface MemberListProps {
  groupId: string;
  members: GroupMember[];
  currentUserId: string;
  isAdmin: boolean;
}

export function MemberList({ groupId, members, currentUserId, isAdmin }: MemberListProps): ReactElement {
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {members.map((member) => {
        const isMe = member.userId === currentUserId;
        const fields = { groupId, userId: member.userId };
        return (
          <li key={member.userId} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="flex items-center gap-3">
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
              <LiveStatusPill userId={member.userId} />
            </div>
            {isAdmin && !isMe ? (
              <div className="flex flex-wrap gap-2">
                {member.role === "member" ? (
                  <InlineAction
                    action={setMemberRole}
                    fields={{ ...fields, role: "admin" }}
                    label="Make admin"
                    pendingLabel="Saving…"
                  />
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
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
