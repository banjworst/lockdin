"use client";

import { useState, useTransition, type ReactElement } from "react";
import { toggleReaction } from "@/app/(app)/safety/actions";
import {
  formatReactors,
  REACTION_EMOJI,
  REACTION_KINDS,
  REACTION_LABELS,
  type ReactionKind,
  type ReactionSummary,
} from "@/lib/reactions/constants";

interface ReactionBarProps {
  sessionId: string;
  summary: ReactionSummary;
  /** False on your own sessions: you see the cheers but can't add your own. */
  canReact: boolean;
}

function toggled(summary: ReactionSummary, kind: ReactionKind): ReactionSummary {
  const isOn = summary.mine.includes(kind);
  const count = (summary.counts[kind] ?? 0) + (isOn ? -1 : 1);
  const rest = Object.fromEntries(Object.entries(summary.counts).filter(([k]) => k !== kind));
  return {
    ...summary,
    counts: count > 0 ? { ...rest, [kind]: count } : rest,
    mine: isOn ? summary.mine.filter((k) => k !== kind) : [...summary.mine, kind],
  };
}

/**
 * Cheers on a finished session (PRD 4.9): a fixed set, one tap each, shown at once and
 * saved in the background. On your own session it lists who cheered.
 */
export function ReactionBar({ sessionId, summary: initial, canReact }: ReactionBarProps): ReactElement | null {
  const [summary, setSummary] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function onToggle(kind: ReactionKind): void {
    const before = summary;
    setSummary(toggled(summary, kind));
    setError(null);
    startTransition(async () => {
      const result = await toggleReaction(sessionId, kind);
      if (result.error) {
        setSummary(before);
        setError(result.error);
      }
    });
  }

  const total = REACTION_KINDS.reduce((sum, kind) => sum + (summary.counts[kind] ?? 0), 0);
  if (!canReact) {
    if (total === 0) {
      return null;
    }
    return (
      <p data-testid="reactions" className="flex flex-wrap items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
        <span aria-hidden="true" className="flex gap-1">
          {REACTION_KINDS.filter((kind) => summary.counts[kind]).map((kind) => (
            <span key={kind}>
              {REACTION_EMOJI[kind]}
              <span className="ml-0.5 tabular-nums">{summary.counts[kind]}</span>
            </span>
          ))}
        </span>
        <span>Cheers from {formatReactors(summary.names)}</span>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div role="group" aria-label="Cheer this session" data-testid="reactions" className="flex flex-wrap gap-2">
        {REACTION_KINDS.map((kind) => {
          const count = summary.counts[kind] ?? 0;
          const isMine = summary.mine.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={isMine}
              aria-label={`${REACTION_LABELS[kind]}${count > 0 ? `, ${count}` : ""}`}
              onClick={() => onToggle(kind)}
              className={`flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-base transition-colors active:scale-95 ${
                isMine
                  ? "border-emerald-500 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-950"
                  : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              }`}
            >
              <span aria-hidden="true">{REACTION_EMOJI[kind]}</span>
              {count > 0 ? (
                <span aria-hidden="true" className="text-sm tabular-nums">
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
