# Decisions Pending Review

Calls made while building the rest of Phase 1 where the PRD didn't give an answer. Each
one is the simpler option. Confirm or change them; anything changed here should also be
added to the PRD.

## Step 7: Weekly totals and leaderboard

1. **Which time counts on a group's leaderboard.** Only time on the goals the group
   shows: its common goal in common mode, or members' goals shared to it in individual
   mode. Private goals and goals shared only to other groups never count.
   *Alternative:* count every hour a member logs, from any goal. That would reveal how
   much time someone spends on private goals.
2. **A session spanning the Monday reset** counts entirely toward the week it **ended**
   in (time is logged when a session ends). *Alternative:* split it at midnight.
3. **Running sessions don't count** on the leaderboard or weekly totals until they end.
   Progress bars do include a running session (PRD 4.3); leaderboards and weekly totals don't.
   *Alternative:* add live time, which would mean refreshing the board every minute.
4. **Weekly champion** is shown as "Last week's champion: …" above this week's board,
   and as a "Champion" badge on last week's board. Ties share the title. It counts all
   goals, even when the board is filtered to one goal.
5. **Which weeks you can view:** this week and last week only. No older history yet.
6. **Members with no time** are still listed, at the bottom, with no rank ("–") and 0s.
   Ties share a rank.
7. **Totals are computed on read** from sessions. The `weekly_summaries` table in PRD
   section 7 isn't built. It can be added later as a cache (for recaps in Phase 2).
8. **Changing a group's timezone mid-week** moves that week's edges right away. Nothing
   stops an admin from doing this.
9. **Leaderboard time format** uses the same "1h 23m 45s" format as progress bars. It
   still ranks by time logged, per the PRD.
10. **Members who left the group** drop off its leaderboard, including past weeks.
11. **Personal weekly totals** (dashboard, on the user's own timezone) include every goal
    the user logged to, private ones included. A common goal of a group they've left
    shows as "A group goal you left", because they can no longer see its name.
12. **Session history isn't built.** Section 8 lists "Session history" under Phase 1,
    but the build order in 12.3 doesn't include it, so I left it out. It needs its own
    decisions: what is shown, to whom, and how far back.

## Step 8: Privacy pass

The audit and its tests are in `supabase/tests/privacy.test.sql`. The three gaps it found
are fixed in `supabase/migrations/20261128010000_privacy_pass.sql`. These calls came up
along the way:

13. **Time from people who left a group stays in the common goal's total.** Their
    individual sessions are hidden from the group once they leave, but the goal's total
    progress keeps their time, because it was logged toward the group's goal.
    *Alternative:* subtract it, so the bar shrinks when someone leaves. To keep the total,
    `goal_progress` now runs as its owner and filters to goals the caller can see.
    Supabase's database linter will flag it as a "security definer view". That's
    expected; a test checks the filter is there.
14. **A pending connection request shows the requester's profile, but not their live
    status.** You see who is asking (name and username), but not whether they're Locked In
    until you accept. Live status is for group mates and accepted connections (PRD 4.4).
15. **Accepted connections see profile and live status only, never goals.** Goal
    visibility is "private" or "the groups it's shared to", so a friend outside your groups
    sees no goals. PRD 5 mentions loosening defaults in settings later.
16. **Group mates can see each other's timezone** (it's on the profile row). It isn't
    shown in the UI. Left as is.
17. **Inviting by username tells a group admin whether that username exists** ("No one
    has that username"). Inviting by username can't work without this. Left as is.

### Security items to schedule before launch (not built; out of scope for the privacy pass)

18. **Rate limiting on our own Server Actions** (invites, invite links, goal saves, timer).
    Supabase Auth limits sign-ups and logins, but nothing limits our actions. This needs
    either a new dependency or a small table-based limiter, so it needs your call.
19. **CSRF:** Next.js Server Actions already reject cross-site posts (they compare the
    Origin and Host headers). No work needed unless we add API routes for mobile.
20. **Error messages:** checked. Actions and pages show generic messages and log details
    on the server only.
21. **Logging:** server errors use `console.error`, which Vercel captures. A structured
    logger would be a new dependency.
