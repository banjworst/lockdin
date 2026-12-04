// Rate limits on the app's own actions (PRD 5). The limits themselves live in the
// database (private.rate_limit_rule in supabase/migrations/*_rate_limits.sql), which
// raises this code once a person passes one.

/** SQLSTATE raised when an action is over its rate limit. */
export const RATE_LIMITED = "LDRAT";

/** Invites, invite links, goal saves and friend requests are limited per hour. */
export const RATE_LIMITED_MESSAGE = "You've done that too many times this hour. Try again later.";

/** The timer is limited per minute. */
export const TIMER_RATE_LIMITED_MESSAGE = "Too many timer changes in a minute. Wait a moment and try again.";
