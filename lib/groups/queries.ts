import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { asGoalMode, type GoalMode, type GroupRole } from "./constants";

// Every query runs as the signed-in user, so row-level security decides what comes
// back. A group the user cannot see simply returns null.

export interface GroupSummary {
  id: string;
  name: string;
  timezone: string;
  goalMode: GoalMode;
  memberCount: number;
  myRole: GroupRole;
  hasAdminNotice: boolean;
}

export interface GroupMember {
  userId: string;
  username: string;
  displayName: string;
  role: GroupRole;
  joinedAt: string;
}

export interface AdminHandoffNotice {
  at: string;
  fromName: string | null;
}

export interface GroupDetail {
  id: string;
  name: string;
  description: string;
  timezone: string;
  goalMode: GoalMode;
  members: GroupMember[];
  myRole: GroupRole;
  adminNotice: AdminHandoffNotice | null;
}

export interface MyInvite {
  inviteId: string;
  groupId: string;
  groupName: string;
  memberCount: number;
  inviterName: string;
}

export interface PendingInvite {
  inviteId: string;
  username: string;
}

export interface InviteLinkPreview {
  groupId: string;
  groupName: string;
  memberCount: number;
  isMember: boolean;
  isExpired: boolean;
}

export interface InviteLink {
  token: string;
  expiresAt: string;
}

const LOAD_ERROR = "Could not load your groups. Please try again.";

function fail(context: string, error: unknown): never {
  console.error(`${context}: ${describeError(error)}`);
  throw new Error(LOAD_ERROR);
}

function asRole(role: string): GroupRole {
  return role === "admin" ? "admin" : "member";
}

/** Groups the user belongs to, newest first. */
export async function listMyGroups(userId: string): Promise<GroupSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_members")
    .select("role, admin_handoff_at, groups!inner(id, name, timezone, goal_mode, group_members(count))")
    .eq("user_id", userId)
    .order("joined_at", { ascending: false });

  if (error) {
    fail("Failed to list groups", error);
  }
  return data.map((row) => ({
    id: row.groups.id,
    name: row.groups.name,
    timezone: row.groups.timezone,
    goalMode: asGoalMode(row.groups.goal_mode),
    memberCount: row.groups.group_members[0]?.count ?? 0,
    myRole: asRole(row.role),
    hasAdminNotice: row.admin_handoff_at !== null,
  }));
}

/** A group with its members, or null if it does not exist or the user is not in it. */
export async function getGroupDetail(groupId: string, userId: string): Promise<GroupDetail | null> {
  const supabase = await createClient();
  const [groupResult, membersResult] = await Promise.all([
    supabase.from("groups").select("id, name, description, timezone, goal_mode").eq("id", groupId).maybeSingle(),
    supabase
      .from("group_members")
      .select("user_id, role, joined_at, admin_handoff_at, admin_handoff_from_name, profiles(username, display_name)")
      .eq("group_id", groupId)
      .order("joined_at"),
  ]);

  if (groupResult.error) {
    fail("Failed to load group", groupResult.error);
  }
  if (membersResult.error) {
    fail("Failed to load group members", membersResult.error);
  }
  const me = membersResult.data.find((row) => row.user_id === userId);
  if (!groupResult.data || !me) {
    return null;
  }

  const { goal_mode: goalMode, ...group } = groupResult.data;
  return {
    ...group,
    goalMode: asGoalMode(goalMode),
    members: membersResult.data.map((row) => ({
      userId: row.user_id,
      username: row.profiles.username,
      displayName: row.profiles.display_name,
      role: asRole(row.role),
      joinedAt: row.joined_at,
    })),
    myRole: asRole(me.role),
    adminNotice: me.admin_handoff_at
      ? { at: me.admin_handoff_at, fromName: me.admin_handoff_from_name }
      : null,
  };
}

/** Invites waiting for the user to accept or decline. */
export async function listMyInvites(): Promise<MyInvite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_group_invites");
  if (error) {
    fail("Failed to list invites", error);
  }
  return data.map((row) => ({
    inviteId: row.invite_id,
    groupId: row.group_id,
    groupName: row.group_name,
    memberCount: row.member_count,
    inviterName: row.inviter_display_name,
  }));
}

/** Pending username invites for a group (admins only). */
export async function listPendingInvites(groupId: string): Promise<PendingInvite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("group_pending_invites", { p_group_id: groupId });
  if (error) {
    fail("Failed to list pending invites", error);
  }
  return data.map((row) => ({ inviteId: row.invite_id, username: row.username }));
}

/** The group's invite link, or null if there is none (admins only). */
export async function getInviteLink(groupId: string): Promise<InviteLink | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("group_invite_links")
    .select("token, expires_at")
    .eq("group_id", groupId)
    .maybeSingle();
  if (error) {
    fail("Failed to load invite link", error);
  }
  return data ? { token: data.token, expiresAt: data.expires_at } : null;
}

/** What an invite link points to, or null if the link is invalid or turned off. */
export async function previewInviteLink(token: string): Promise<InviteLinkPreview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("preview_group_invite_link", { p_token: token });
  if (error) {
    fail("Failed to preview invite link", error);
  }
  const row = data[0];
  return row
    ? {
        groupId: row.group_id,
        groupName: row.group_name,
        memberCount: row.member_count,
        isMember: row.is_member,
        isExpired: row.is_expired,
      }
    : null;
}
