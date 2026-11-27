import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/**
 * Redirects after a change, first dropping cached copies of every page. Without this
 * the browser can reuse a page it rendered earlier (e.g. /goals before a delete) and
 * show stale data. Goals and groups appear on several pages, so refresh them all.
 */
export function redirectFresh(path: string): never {
  revalidatePath("/", "layout");
  redirect(path);
}
