"use client";

import { createContext, useContext, type ReactElement, type ReactNode } from "react";
import type { AvatarUrls } from "@/lib/avatars/queries";
import { initials } from "@/lib/avatars/paths";

const AvatarContext = createContext<AvatarUrls>({});

/** Shares a page's signed photo links (from getAvatarUrls) with every Avatar inside it. */
export function AvatarProvider({ urls, children }: { urls: AvatarUrls; children: ReactNode }): ReactElement {
  const outer = useContext(AvatarContext);
  return <AvatarContext.Provider value={{ ...outer, ...urls }}>{children}</AvatarContext.Provider>;
}

const SIZES = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-20 text-2xl",
} as const;

interface AvatarProps {
  userId: string;
  displayName: string;
  size?: keyof typeof SIZES;
  /** A link to use instead of the page's, e.g. a preview of a photo just picked. */
  src?: string | null;
}

/**
 * A round profile picture, or the person's initials when they have none (or the viewer
 * can't see it). Decorative: the name is always shown beside it, so it has no alt text.
 */
export function Avatar({ userId, displayName, size = "md", src }: AvatarProps): ReactElement {
  const pageUrl = useContext(AvatarContext)[userId];
  const url = src === undefined ? pageUrl : (src ?? undefined);
  const className = `${SIZES[size]} shrink-0 rounded-full`;
  if (url) {
    // A plain img: signed links change every load, so the image optimizer's cache wouldn't help.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`${className} bg-zinc-100 object-cover dark:bg-zinc-800`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} flex items-center justify-center bg-zinc-200 font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300`}
    >
      {initials(displayName)}
    </span>
  );
}
