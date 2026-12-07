import Link from "next/link";
import type { ReactElement, ReactNode } from "react";
import { signOut } from "@/app/(auth)/actions";
import { Avatar, AvatarProvider } from "@/components/ui/avatar";
import { getOptionalUser, getProfile } from "@/lib/auth/session";
import { getAvatarUrls } from "@/lib/avatars/queries";

/**
 * The account menu with the signed-in user's photo (or initials). Render behind <Suspense>.
 * Never redirects: signed-out visitors can open invite links in this layout, so they just
 * get no menu, and someone mid-onboarding gets the plain one (to sign out).
 */
export async function AccountMenu(): Promise<ReactElement | null> {
  const user = await getOptionalUser();
  if (!user) {
    return null;
  }
  const profile = await getProfile(user.id);
  if (!profile) {
    return <AccountMenuView />;
  }
  const avatars = await getAvatarUrls([user.id]);
  return (
    <AccountMenuView>
      <AvatarProvider urls={avatars}>
        <Avatar userId={user.id} displayName={profile.displayName} size="sm" />
      </AvatarProvider>
    </AccountMenuView>
  );
}

/**
 * Account menu in the top bar: Settings, and Sign out, which takes two deliberate taps
 * instead of being a bare link next to the navigation. A native <details> element, so it
 * opens without JavaScript and is keyboard accessible. Without a photo (e.g. while the
 * profile loads) it reads "Account".
 */
export function AccountMenuView({ children }: { children?: ReactNode }): ReactElement {
  return (
    <details className="relative ml-auto">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-1 py-1 text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 [&::-webkit-details-marker]:hidden">
        {children}
        <span className={children ? "sr-only" : undefined}>Account</span>
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-44 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
        <Link
          href="/settings"
          className="block rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Settings
        </Link>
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
