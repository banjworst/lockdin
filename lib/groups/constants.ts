// Mirrors private.max_group_members() in the database, which is what enforces it.
export const MAX_GROUP_MEMBERS = 25;

export const GROUP_NAME_MAX_LENGTH = 60;
export const GROUP_DESCRIPTION_MAX_LENGTH = 500;

export type GroupRole = "admin" | "member";
