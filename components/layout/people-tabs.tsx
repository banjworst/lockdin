import Link from "next/link";
import type { ReactElement } from "react";

/** Switches between Groups and Friends, which share the Groups tab. */
export function PeopleTabs({ current }: { current: "groups" | "friends" }): ReactElement {
  const tab = (key: "groups" | "friends", href: string, label: string): ReactElement => (
    <Link
      href={href}
      aria-current={current === key ? "page" : undefined}
      className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-4 text-sm font-medium ${
        current === key
          ? "bg-white shadow-sm dark:bg-zinc-800"
          : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Groups and friends" className="flex gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
      {tab("groups", "/groups", "Groups")}
      {tab("friends", "/friends", "Friends")}
    </nav>
  );
}
