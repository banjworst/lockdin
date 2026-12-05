import type { ReactElement } from "react";
import { signOut } from "@/app/(auth)/actions";

/**
 * Account menu in the top bar. Sign out sits inside it, so it takes two deliberate taps
 * instead of being a bare link next to the navigation. A native <details> element, so it
 * opens without JavaScript and is keyboard accessible.
 */
export function AccountMenu(): ReactElement {
  return (
    <details className="relative ml-auto">
      <summary className="cursor-pointer list-none rounded-lg px-2 py-1 text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 [&::-webkit-details-marker]:hidden">
        Account
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-40 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
        <form action={signOut}>
          <button
            type="submit"
            className="w-full rounded-lg px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
