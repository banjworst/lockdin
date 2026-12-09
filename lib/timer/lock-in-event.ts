// The tab bar's Lock In button asks the timer (mounted once in the app layout) to act:
// open the full-screen view while a session runs, or ready the goal picker otherwise.
export const LOCK_IN_EVENT = "lockdin:lock-in";

const RETRY_MS = 150;
const MAX_TRIES = 20;

/**
 * Sends the request. The timer marks it handled (preventDefault); until the timer has
 * loaded and hydrated, nobody does, so it tries again for up to 3 seconds.
 */
export function requestLockIn(): void {
  let tries = 0;
  function attempt(): void {
    tries += 1;
    const handled = !window.dispatchEvent(new Event(LOCK_IN_EVENT, { cancelable: true }));
    if (!handled && tries < MAX_TRIES) {
      window.setTimeout(attempt, RETRY_MS);
    }
  }
  attempt();
}
