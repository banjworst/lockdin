// Cheers on finished sessions (PRD 4.9). Keep in sync with reactions_kind in
// supabase/migrations/*_reactions_reports_blocks.sql.

export const REACTION_KINDS = ["clap", "fire", "strong", "target"] as const;

export type ReactionKind = (typeof REACTION_KINDS)[number];

export const REACTION_EMOJI: Record<ReactionKind, string> = {
  clap: "👏",
  fire: "🔥",
  strong: "💪",
  target: "🎯",
};

/** Spoken names for screen readers and button labels. */
export const REACTION_LABELS: Record<ReactionKind, string> = {
  clap: "Clap",
  fire: "Fire",
  strong: "Strong",
  target: "On target",
};

export function parseReactionKind(value: string): ReactionKind | null {
  return (REACTION_KINDS as readonly string[]).includes(value) ? (value as ReactionKind) : null;
}

export interface ReactionSummary {
  /** How many of each kind; kinds with none are absent. */
  counts: Partial<Record<ReactionKind, number>>;
  /** The viewer's own reactions. */
  mine: ReactionKind[];
  /** Display names of everyone who reacted, first come first. */
  names: string[];
}

export const EMPTY_REACTIONS: ReactionSummary = { counts: {}, mine: [], names: [] };

interface ReactionRow {
  sessionId: string;
  userId: string;
  displayName: string;
  kind: string;
}

/** Groups reaction rows (oldest first) by session into counts, the viewer's own, and who reacted. */
export function summarizeReactions(rows: readonly ReactionRow[], viewerId: string): Map<string, ReactionSummary> {
  const bySession = new Map<string, ReactionSummary>();
  for (const row of rows) {
    const kind = parseReactionKind(row.kind);
    if (!kind) {
      continue;
    }
    const current = bySession.get(row.sessionId) ?? EMPTY_REACTIONS;
    bySession.set(row.sessionId, {
      counts: { ...current.counts, [kind]: (current.counts[kind] ?? 0) + 1 },
      mine: row.userId === viewerId ? [...current.mine, kind] : current.mine,
      names: current.names.includes(row.displayName) ? current.names : [...current.names, row.displayName],
    });
  }
  return bySession;
}

/** "Ben", "Ben and Cleo", "Ben, Cleo and 3 others". */
export function formatReactors(names: readonly string[]): string {
  if (names.length <= 2) {
    return names.join(" and ");
  }
  const others = names.length - 2;
  return `${names[0]}, ${names[1]} and ${others} ${others === 1 ? "other" : "others"}`;
}
