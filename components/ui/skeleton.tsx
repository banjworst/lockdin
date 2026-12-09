import type { ReactElement } from "react";

export type SkeletonLayout = "home" | "list" | "form" | "detail";

const BLOCK = "rounded-lg bg-zinc-200 dark:bg-zinc-800";

function Bar({ className }: { className: string }): ReactElement {
  return <div className={`${BLOCK} ${className}`} />;
}

/**
 * Grey placeholders shaped like the page that's loading, in place of "Loading…" text.
 * Screen readers hear "Loading"; the pulse stops for people who prefer reduced motion.
 */
export function PageSkeleton({ layout }: { layout: SkeletonLayout }): ReactElement {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4 motion-safe:animate-pulse">
      <span className="sr-only">Loading…</span>
      {layout === "home" ? (
        <>
          <div className="flex items-center gap-3">
            <div className="size-12 rounded-full bg-zinc-200 dark:bg-zinc-800" />
            <div className="flex flex-col gap-2">
              <Bar className="h-6 w-40" />
              <Bar className="h-4 w-28" />
            </div>
          </div>
          <Bar className="h-5 w-48" />
          <Bar className="h-28 w-full" />
          <Bar className="h-24 w-full" />
          <Bar className="h-24 w-full" />
        </>
      ) : null}
      {layout === "list" ? (
        <>
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center gap-3">
              <div className="size-9 shrink-0 rounded-full bg-zinc-200 dark:bg-zinc-800" />
              <div className="flex flex-1 flex-col gap-2">
                <Bar className="h-4 w-2/3" />
                <Bar className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </>
      ) : null}
      {layout === "form" ? (
        <>
          {[0, 1, 2].map((field) => (
            <div key={field} className="flex flex-col gap-2">
              <Bar className="h-4 w-24" />
              <Bar className="h-10 w-full" />
            </div>
          ))}
          <Bar className="h-10 w-32" />
        </>
      ) : null}
      {layout === "detail" ? (
        <>
          <Bar className="h-7 w-1/2" />
          <Bar className="h-4 w-1/3" />
          <Bar className="h-32 w-full" />
          <Bar className="h-20 w-full" />
        </>
      ) : null}
    </div>
  );
}
