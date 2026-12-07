import type { ReactElement } from "react";
import type { StatusState } from "@/lib/timer/constants";

/** Each status's color, fading down from the top of the page into the background. */
const WASH_STYLES: Record<StatusState, string> = {
  locked_in: "from-emerald-500/30 dark:from-emerald-500/40",
  off_the_clock: "from-amber-500/30 dark:from-amber-500/40",
  resting: "from-sky-400/35 dark:from-sky-400/45",
};

/**
 * A soft band of your status color across the top ~35% of every signed-in page, behind
 * the content. Purely decorative. Vacation mode adds swaying palms and a few birds
 * drifting across; with reduced motion the palms hold still and the birds stay away.
 *
 * Absolutely positioned against the page (nothing above it in the layout is positioned),
 * so it scrolls away with the top of the page instead of following you down.
 */
export function StatusWash({ state }: { state: StatusState }): ReactElement {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[35vh] overflow-hidden">
      <div className={`absolute inset-0 bg-linear-to-b to-transparent ${WASH_STYLES[state]}`} />
      {state === "resting" ? <VacationScene /> : null}
    </div>
  );
}

const PALM = "stroke-emerald-950/45 dark:stroke-emerald-950/70";

function Palm({ side }: { side: "left" | "right" }): ReactElement {
  const isLeft = side === "left";
  return (
    <svg
      viewBox="0 0 110 240"
      fill="none"
      strokeLinecap="round"
      className={`absolute bottom-0 h-[70%] max-h-60 ${isLeft ? "left-0" : "right-0 -scale-x-100"}`}
    >
      <g
        style={{
          transformOrigin: "40px 240px",
          // The two palms sway out of step.
          ...(isLeft ? {} : { animationDuration: "4.2s", animationDirection: "alternate-reverse" }),
        }}
        className={`animate-palm-sway motion-reduce:animate-none ${PALM}`}
      >
        <path d="M40 240 Q36 200 44 160" strokeWidth={5} />
        <path d="M44 160 Q10 140 -2 152" strokeWidth={4} />
        <path d="M44 160 Q20 128 8 118" strokeWidth={4} />
        <path d="M44 160 Q60 122 54 108" strokeWidth={4} />
        <path d="M44 160 Q78 134 92 130" strokeWidth={4} />
      </g>
    </svg>
  );
}

/** Staggered so the birds never move in step. */
const BIRDS = [
  { top: "22%", width: 24, duration: "7s", delay: "-1s" },
  { top: "38%", width: 20, duration: "9.5s", delay: "2s" },
  { top: "14%", width: 16, duration: "12s", delay: "5.5s" },
] as const;

function VacationScene(): ReactElement {
  return (
    <>
      <Palm side="left" />
      <Palm side="right" />
      {BIRDS.map((bird) => (
        <svg
          key={bird.top}
          viewBox="0 -6 24 8"
          width={bird.width}
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          // Backwards fill keeps a bird off-screen until its start.
          style={{ top: bird.top, animationDuration: bird.duration, animationDelay: bird.delay, animationFillMode: "backwards" }}
          className="absolute left-0 animate-bird-drift stroke-sky-900/40 motion-reduce:hidden dark:stroke-white/50"
        >
          <path d="M0 0 Q6 -6 12 0 Q18 -6 24 0" />
        </svg>
      ))}
    </>
  );
}
