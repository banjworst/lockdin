import {
  GOAL_TARGET_HOURS_MAX,
  GOAL_TITLE_MAX_LENGTH,
  parseVisibility,
  type GoalVisibility,
} from "@/lib/goals/constants";
import { isUuid, toResult, type FieldErrors, type ValidationResult } from "./shared";

export interface RawGoalInput {
  title: string;
  targetHours: string;
  deadline: string;
  visibility: string;
  groupIds: string[];
}

export interface GoalInput {
  title: string;
  targetHours: number | null;
  /** YYYY-MM-DD, a calendar date with no time or timezone. */
  deadline: string | null;
  visibility: GoalVisibility;
  groupIds: string[];
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

function parseTargetHours(raw: string): { value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null };
  }
  const hours = Number(trimmed);
  if (!Number.isFinite(hours) || hours <= 0) {
    return { value: null, error: "Enter a number of hours above 0, or leave it blank." };
  }
  if (hours > GOAL_TARGET_HOURS_MAX) {
    return { value: null, error: `Use at most ${GOAL_TARGET_HOURS_MAX.toLocaleString("en-US")} hours.` };
  }
  // The database stores two decimal places.
  return { value: Math.round(hours * 100) / 100 };
}

/** Accepts a real calendar date (rejects e.g. 2027-02-30), or blank. */
function parseDeadline(raw: string): { value: string | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null };
  }
  const date = new Date(`${trimmed}T00:00:00Z`);
  const isRealDate = DATE_PATTERN.test(trimmed) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(trimmed);
  const year = Number(trimmed.slice(0, 4));
  if (!isRealDate || year < MIN_YEAR || year > MAX_YEAR) {
    return { value: null, error: "Choose a valid date, or leave it blank." };
  }
  return { value: trimmed };
}

export interface RawGoalDetails {
  title: string;
  targetHours: string;
  deadline: string;
}

export interface GoalDetails {
  title: string;
  targetHours: number | null;
  deadline: string | null;
}

/** Title, target, and deadline: the parts shared by personal goals and a group's common goal. */
export function validateGoalDetails(raw: RawGoalDetails): ValidationResult<GoalDetails> {
  const title = raw.title.trim();
  const target = parseTargetHours(raw.targetHours);
  const deadline = parseDeadline(raw.deadline);
  const errors: FieldErrors<GoalDetails> = {};

  if (!title) {
    errors.title = "Enter a goal name.";
  } else if (title.length > GOAL_TITLE_MAX_LENGTH) {
    errors.title = `Use at most ${GOAL_TITLE_MAX_LENGTH} characters.`;
  }
  if (target.error) {
    errors.targetHours = target.error;
  }
  if (deadline.error) {
    errors.deadline = deadline.error;
  }
  return toResult({ title, targetHours: target.value, deadline: deadline.value }, errors);
}

export function validateGoal(raw: RawGoalInput): ValidationResult<GoalInput> {
  const details = validateGoalDetails(raw);
  const parsedVisibility = parseVisibility(raw.visibility);
  const visibility: GoalVisibility = parsedVisibility ?? "groups";
  const groupIds = [...new Set(raw.groupIds)];
  const errors: FieldErrors<GoalInput> = details.isValid ? {} : { ...details.fieldErrors };
  const { title, targetHours, deadline } = details.isValid
    ? details.value
    : { title: raw.title.trim(), targetHours: null, deadline: null };

  if (!parsedVisibility) {
    errors.visibility = "Choose who can see this goal.";
  }
  if (groupIds.some((id) => !isUuid(id))) {
    errors.groupIds = "Something went wrong with the groups you picked. Reload and try again.";
  } else if (visibility === "groups" && groupIds.length === 0) {
    errors.groupIds = "Pick at least one group, or choose Friends or Private.";
  }

  return toResult<GoalInput>({ title, targetHours, deadline, visibility, groupIds }, errors);
}
