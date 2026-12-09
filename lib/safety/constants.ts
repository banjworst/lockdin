// Reports (app store rules for user content). Keep in sync with reports_reason in
// supabase/migrations/*_reactions_reports_blocks.sql.

export const REPORT_REASONS = ["inappropriate_photo", "harassment", "spam", "other"] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  inappropriate_photo: "Inappropriate photo",
  harassment: "Harassment or bullying",
  spam: "Spam or fake activity",
  other: "Something else",
};

export const REPORT_DETAILS_MAX_LENGTH = 500;

export function parseReportReason(value: string): ReportReason | null {
  return (REPORT_REASONS as readonly string[]).includes(value) ? (value as ReportReason) : null;
}
