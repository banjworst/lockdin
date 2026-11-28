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
