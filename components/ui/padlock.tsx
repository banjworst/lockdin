import type { ReactElement } from "react";

const SHACKLE_MOTION = {
  /** Sign-in screen: opens and closes on a slow loop. */
  loop: "animate-lock-loop",
  none: "",
} as const;

interface PadlockProps {
  motion?: keyof typeof SHACKLE_MOTION;
  className?: string;
}

/**
 * The LockdIn padlock, drawn as SVG so it looks the same on every platform (unlike the
 * emoji). Only the shackle moves. With reduced motion, or no motion, it rests closed.
 * Decorative: always paired with text that says the same thing.
 */
export function Padlock({ motion = "none", className = "size-8" }: PadlockProps): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M8 11V7.5a4 4 0 0 1 8 0V11"
        className={`${SHACKLE_MOTION[motion]} motion-reduce:animate-none`}
      />
      <rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor" fillOpacity={0.12} />
      <path d="M12 15v2.5" />
    </svg>
  );
}
