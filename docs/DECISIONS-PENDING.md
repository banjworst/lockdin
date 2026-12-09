# Decisions Pending Review

## Answers (2026-11-28)

Reviewed with the owner. Items marked **change** still need building, and the PRD still needs to be updated to match.

| # | Decision |
|---|---|
| 1 | Confirmed: only time on goals the group shows counts. |
| 2 | **Change:** split at midnight. Time before Sunday 23:59:59 (group timezone) counts toward the week the session started in; time after counts toward the new week. |
| 3 | **Change:** running sessions count live on the leaderboard and weekly totals. |
| 4 | **Change:** the champion follows the goal filter (each goal has its own champion). Ties still share. |
| 5 | **Change:** full week-by-week history back to the group's creation. |
| 6 | Confirmed: zero-time members listed at the bottom with "–". |
| 7, 9 | Not asked (implementation details); kept as they are. |
| 8 | **Change:** group timezone is locked after creation (matches PRD 4.7). |
| 10 | Confirmed: leavers drop off every week, past ones included. |
| 11 | Confirmed. |
| 12 | **Change:** build session history, visible to group mates for goals shared to that group, all time. |
| 13 | **Change:** subtract a leaver's contribution from the common goal total. The security-definer `goal_progress` view can go back to running as the caller. |
| 14, 16, 17 | Confirmed. |
| 15 | **Change:** goal visibility becomes Private / Groups / Friends. "Friends" means accepted connections. No public option. |
| 18 | **Change:** build a small table-based rate limiter (no new dependency). |
| 19, 20 | Informational, nothing to decide. |
| 21 | Confirmed: keep console.error. |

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
15. **Accepted connections see profile and live status, plus goals marked Friends.**
    *Updated in step 11:* goals marked Friends, with their sessions, are visible to accepted
    connections as well as to the groups they're shared to. Private and group-only goals
    stay hidden from friends, and a friend outside your groups never sees which groups a
    goal is shared to. PRD 5 mentions loosening defaults in settings later.
16. **Group mates can see each other's timezone** (it's on the profile row). It isn't
    shown in the UI. Left as is.
17. **Inviting by username tells a group admin whether that username exists** ("No one
    has that username"). Inviting by username can't work without this. Left as is.

### Security items to schedule before launch (not built; out of scope for the privacy pass)

18. **Rate limiting on our own Server Actions** (invites, invite links, goal saves, timer).
    Supabase Auth limits sign-ups and logins, but nothing limits our actions. This needs
    either a new dependency or a small table-based limiter, so it needs your call.
    *Built in step 12:* a table-based limiter in the database functions themselves, so
    calling the API directly can't skip it. Per person: timer 30 a minute; goal saves 60,
    invites 30, new invite links 10, joins by link 20 and friend requests 30 an hour
    (`private.rate_limit_rule`). Friend requests weren't in the original list but look up
    usernames like invites, so they're limited too. An unknown username now counts as an
    attempt, which caps how fast anyone can check which usernames exist (see 17).
19. **CSRF:** Next.js Server Actions already reject cross-site posts (they compare the
    Origin and Host headers). No work needed unless we add API routes for mobile.
20. **Error messages:** checked. Actions and pages show generic messages and log details
    on the server only.
21. **Logging:** server errors use `console.error`, which Vercel captures. A structured
    logger would be a new dependency.
22. **Custom SMTP for auth emails.** Supabase's built-in sender is for testing: only a few
    emails an hour, and it may deliver only to the project's team. For the friends test
    (weekend of 2026-12-05), "Confirm email" is turned off in production, so sign-up goes
    straight to onboarding without an email. Before launch: set up a sender (e.g. Resend
    or Postmark, a new external account plus DNS records for the domain), connect it
    under Authentication → Emails → SMTP, then turn "Confirm email" back on. The app
    already handles both settings (`/check-email` vs `/onboarding` after sign-up).
23. **Delete profile photos with the account.** Photos live in the private `avatars` bucket.
    Storage refuses SQL deletes (`protect_objects_delete`), so the database cascade that
    removes a deleted account's rows can't remove its photo. When in-app account deletion
    is built (PRD 4.1), it must also delete the files in `avatars/<user id>/` through the
    Storage API. Until then, deleting a user in the Supabase dashboard leaves their photo
    file behind (unreachable: no profile points to it and no one can read that folder).
    **Done 2026-12-07:** Settings > Danger zone removes the files first, then deletes the
    account. Deleting a user from the Supabase dashboard still leaves the file behind.
24. **Weekly-total db tests fail in the first hours of each week.** `weekly_totals.test.sql`
    puts sessions 1 to 2.5 hours before `now()` and expects them in "this week" (Chicago).
    Run just after Monday midnight Central, they fall into last week and 6 tests fail.
    The e2e flows `history.spec.ts` and `leaderboard.spec.ts` do the same (a backdated
    60-minute session lands yesterday and last week just after midnight). The code is
    fine; the tests should pin their own clock (e.g. midweek timestamps).

## Phase 2: Engagement (started 2026-12-08)

Build order, one branch per step:

1. Projected finish date
2. Streaks and a weekly target ring
3. Session-complete sheet and proof-of-work photos
4. Cheers and reactions, with report and block (Apple guideline 1.2 for user content)
5. Group activity feed
6. Friend-went-live notifications
7. Weekly recap
8. App-ready UX pass: navigation (Home, Groups, Lock In, Activity, You), skeleton loading,
   empty states, onboarding, push permission pre-prompt

Decided with the owner (2026-12-08):

| # | Decision |
|---|---|
| P1 | Resting pauses a streak: Resting days neither break nor extend it. |
| P2 | A streak day is any day (user's timezone) with time from a finished session. |
| P3 | Weekly hour target is one per person, across all goals, shown as a ring on Home. |
| P4 | Weekly recap is in-app only; no saving or sharing it as an image for now. |

Calls made while building (confirm or change):

25. **Projected finish pace** averages the last 28 days of time on the goal, or the goal's
    whole life if younger, but never fewer than 7 days, so one long session doesn't pull the
    date in by weeks. Needs 30 minutes of recent time first ("Log a bit more time…"). Over 5
    years out reads "more than 5 years away". A running session counts as it goes. Shown on
    your own goals (Home, Goals, the goal page) and on a group's common goal ("If the group
    keeps going…"), not on other people's goals. Dates are on the viewer's own calendar.
26. **Streaks are only shown to you**, on Home, for now. Group mates don't see them. A day
    counts on your own calendar; a session past midnight counts on both days. A paused
    (unfinished) session doesn't count until it ends. Resting history is new: it is
    recorded from 2026-12-08 on, so earlier Resting days aren't known.
27. **The weekly target lives in its own owner-only table**, not on the profile row,
    because group mates can read profiles. It's set in Settings; Home shows a ring.
28. **The "your streak ends at midnight" reminder** needs a scheduled job (pg_cron) to
    send pushes at a set local time. It's deferred to step 6 (notifications).
29. **Who sees a proof photo:** the owner, and members of the group(s) the session counted
    toward: groups its goal is shared to (individual mode), or the group whose common goal
    it is, while both people are in that group. Friends who can see a Friends goal's
    sessions don't see its photos (PRD 5: "visible only to the group the session was
    logged to"). A photo can be added from the session-complete sheet or later from the
    session page, and replaced or removed by the owner. One photo per session.
30. **Photo files when things are deleted:** deleting your goal or your account removes
    your proof files. Removing a group's common goal (an admin) deletes its sessions, but
    members' photo files stay behind, unreachable, because an admin can't delete files in
    other people's folders. A periodic cleanup (service role) can clear them later.
31. **The session-complete sheet** opens only when you end a session yourself (End
    session, or "No, end session" at the check-in), not when a pause expires overnight.
32. **Reactions** are a fixed set (👏 🔥 💪 🎯) on finished sessions only, one of each per
    person, toggled on and off. You can't react to your own sessions; your session page
    lists who cheered. A running session can't be cheered, so nothing interrupts a
    lock-in. Shown on the session page now; the activity feed (step 5) will show them too.
33. **Blocking is one-way and silent.** It hides their photos and cheers from you, stops
    their cheers, friend requests and group invites to you (and yours to them), and removes
    any friend connection or pending request and invite between you. Shared groups carry
    on: you still see each other on leaderboards and live status. Unblock in Settings.
34. **Reports** go to the `reports` table, reviewed in the Supabase dashboard (open ones:
    `resolved_at is null`). Apple expects reports to be acted on within 24 hours; before
    launch, decide who reviews them and how you're alerted (e.g. a daily email).
35. **Deploy order:** the reactions migration makes `sessions → profiles` ambiguous for
    PostgREST (through `reports`), so the session page's query now names its foreign key.
    Ship this migration and code together.
36. **Activity feed:** finished sessions newest first (by end time), with any proof photo
    you may see and cheers you can add in place. A group's page shows its latest five as
    "Activity" (replacing "Recent sessions"), linking to all its sessions. `/activity`
    is your own feed: you, your group mates, and your friends, by the same rules as
    session history. People you blocked are left out of both. It's reached from the new
    navigation in step 8. Joins, streak milestones and other events aren't in the feed yet.
37. **Notifications** (all need the person to have turned on push in Settings):
    "Ben is Locked In" to group mates and friends (never the goal; at most once an hour per
    person; replaces the last one rather than stacking; not sent if you're Locked In
    yourself, muted them, or either of you blocked the other). Tapping it opens Home with a
    "Ben is Locked In. Pick a goal and press Start above" note. Cheers notify the session's
    owner (at most once per session per 10 minutes). A streak reminder goes out in the 8 PM
    hour, local time, once a day, if today could break a streak. Each kind can be turned
    off; quiet hours default to 10 PM-8 AM on your own clock. The 2-hour check-in ignores
    quiet hours: it's about your own running timer.
38. **Speed fixes found while testing:** Home's "Locked in now" read every profile in the
    database and let row-level security filter them (about 400 ms each with ~4,000
    profiles locally); the timer's goal picker did the same with every common goal. Both
    now start from your own groups and connections (`my_status_people`,
    `my_common_goals`). The e2e helpers also now close earlier tests' browser windows,
    which had been piling up in each worker and causing the slow, flaky runs; the desktop
    flows went from about 3.5 minutes to about 1.2.
39. **Weekly recap** (decision P4, in-app only): `/recap` shows last week; `/recap?week=0`
    shows this week so far. Home links to it on Sunday (this week so far) and Monday (last
    week), on your own clock. Cards: time logged (with the change from the week before and
    the weekly target), goals that got time, the top person in each of your groups (on the
    group's own week), your streak (as of today), and where your goals with a target are
    headed at today's pace. No push or email for it yet; a Monday push could come with
    step 8's notification work if wanted.
40. **Navigation (step 8):** phones get a bottom bar of Home · Groups · Lock In · Activity ·
    You. Lock In opens the running session full screen, or puts you on the timer's goal
    picker (one tap from Start), or goes to New goal if you have none. It deliberately
    does not start a session by itself. Groups holds Friends too (a Groups | Friends
    switch); You links to Goals, History, Weekly recap, Friends and Settings. Wider
    screens keep the top bar: Groups · Activity · You. No URLs changed.
41. **Onboarding** is three steps: profile, a first goal (skippable), then "Work alongside
    others" (create a group, add a friend, or go to Home). Invite links and other saved
    destinations still skip straight to where they point after the profile step.
42. **Push pre-prompt:** after a finished session, the complete sheet asks in our own
    words before the browser's permission prompt. Answered once per browser ("Not now"
    included); Settings keeps the full switch. Never asked at sign-up.
43. **Loading and empty states:** every page shows a grey skeleton shaped like the page
    (no pulse under reduced motion) instead of "Loading…"; empty lists explain what goes
    there and offer the next step.
