# LockdIn PRD

## 1. Overview

**Summary.** A social accountability app where users start and stop a work timer toward any goal, and friends in shared groups see who is working now, who logged the most hours this week, and who is on pace to finish. It began with a friend group studying for tech certifications and generalizes to any group effort: gym crews, marathon training, exam prep, side projects. Positioning: Strava for anything you are working toward.

**Problem.** Accountability groups depend on people announcing every work session. That costs time and focus, and it fades fast. The app replaces announcements with one tap and turns the time into a leaderboard and progress picture.

**Target users.** Friend groups studying for certifications or exams, fitness and training partners, students and career-changers, and solo users who want a focused timer with progress tracking.

## 2. Goals and Non-Goals

**Goals**

- Make showing up visible with one tap and no announcements
- Make friendly competition and progress visible through weekly leaderboards, projected finish dates, and recaps
- Support any goal type and many groups per user
- Work for solo users as well as groups
- Launch on web first, with native mobile apps to follow

**Non-goals for launch**

- Integrations with study sites or third-party platforms (API access is limited and low priority)
- Paid tiers (launch is free)
- Public profiles or public discovery of users and goals

## 3. Core User Flow

1. Pick a goal.
2. Tap Start. Status flips to Locked In and the timer begins.
3. Work. On mobile with strict mode on, other apps are blocked and distractions are counted.
4. Tap Stop. Optionally attach a proof-of-work photo.
5. The session saves to the goal and adds to the weekly total.
6. Leaderboard, progress bar, projected finish date, and focus score update.

## 4. Functional Requirements

### 4.1 Accounts and Profiles

- Email sign-up and login
- Unique username, display name, and profile photo
- Timezone defaults to the device setting, with a manual override from the full list of timezones
- Account deletion removes all of the user's data

### 4.2 Connections and Groups

- Users create groups with a name and description and invite members by username or invite link
- A user can belong to many groups, such as a cert crew, a gym squad, or marathon prep
- Roles: group admin and member
- Maximum 25 members per group
- Users can also connect with each other directly through friend requests
- Each group has its own leaderboard and activity feed
- Group goal mode, chosen by the group's admins:
  - **Individual** (default): members share their own goals to the group, and everyone in it sees them
  - **Common**: the group has one common goal that every member logs time toward. While the group is in common mode, members' personal goals shared to it are hidden from the group (not deleted) and reappear if it switches back to individual

### 4.3 Goals

- Create a goal with a name, such as Security+ or Half Marathon
- Optional target hours and optional deadline
- All sessions accumulate under the goal title
- A goal can be shared to any number of groups; hours count once and appear in every group it is shared to
- Each goal has its own visibility setting:
  - **Private**: only the owner sees it
  - **Groups**: members of the groups it is shared to see it
  - **Friends**: accepted connections see it, in addition to any groups it is shared to. There is no public option
- Progress bar shows time logged against the target, in hours, minutes, and seconds (for example, "1h 23m 45s of 40h")
- While a session is running, its elapsed time is included in that goal's progress bar, updating once a minute (the timer itself counts every second)
- When a session ends, the bar plays a short fill animation showing how much that session added
- A goal belongs to one user (a personal goal) or to one group (that group's common goal). Each group has at most one common goal, and only group admins can set or delete it
- You can log time to your own goals, or to the common goal of a group you are in while that group is in common mode
- Leaving a group, or being removed, unshares your goals from that group and takes your time out of that group's common goal total, so the bar drops by what you contributed

### 4.4 Timer and Live Status

- Three statuses: Locked In (actively working, timer running), Off the Clock (not working), and Resting (vacation or an extended break)
- Start and stop timer counts seconds, minutes, and hours
- Group members see live status in real time
- One session at a time: pick a goal and press Start; the same button ends the session
- Paused or no session shows as Off the Clock. Resting is set by the user and can't be turned on while a session is open
- Live status is visible to group mates and connections only
- "Still Lockd In?" check-in: after 2 hours of running, the timer pauses itself at the 2-hour mark and asks whether the user is still working
  - **Resume** continues the session; the next check-in comes after another 2 hours of running. The paused gap never counts
  - **End** ends the session right there
  - A pause left unanswered ends the session after the user's local midnight, keeping only the time logged before the pause
- Logged time is final: once a session ends, its duration can't be edited. With no movement data to verify effort, the app measures the session itself (and, on mobile, the focus score) rather than letting users adjust it afterward. Sessions are removed only when their goal is deleted
- Session duration is the sum of its running stretches, each measured from server start and end timestamps
- Session history: each user sees all of their own sessions. Group mates see a member's sessions, all time, on goals shared to that group and on the group's common goal. Sessions on private goals are never shown to others; sessions on Friends goals are shown to accepted connections

### 4.5 Strict Mode and Focus Score

Strict mode locks other apps during a session, with the user's permission, so the session stays focused. It follows the goal, not the person.

- Solo users can turn strict mode on for their own goals
- In a group, the group admin can require it for sessions logged toward that group's goals
- A group's strict-mode rule never affects the member's other personal goals
- Each session gets a focus score starting at 100, capped at 100. Leaving the app mid-session costs 7 points. A phone pickup without leaving the app costs 2 points. Penalties never stack: a pickup and an app exit within 60 seconds of each other count as one distraction, charged at the higher penalty. Every clean 25-minute stretch, matching a Pomodoro, earns back 3 points
- The session summary shows the score and the distraction count, for example "92% focused, 1 distraction"
- The main leaderboard ranks by hours. Focus score appears as a separate badge and a "Most Focused" ranking, so users are not penalized for distractions the app cannot see
- The timer keeps running when the user leaves the app, shown as a Live Activity on the iPhone lock screen and an ongoing notification on Android. Leaving costs focus points but never erases time

Platform behavior differs:

| Platform | Tracking | Strict mode |
| --- | --- | --- |
| iPhone | Permission-based app blocking and distraction counts through Apple's Screen Time framework, similar to Opal; requires Apple's entitlement approval | Supported |
| Android | Usage access and app-blocking permissions | Supported |
| Web | Timer runs while the tab is open; no penalty for working in other windows | Not available |

### 4.6 Proof of Work

- Optional photo when ending a session, attached to that session
- Visible only to the group the session was logged to, never public

### 4.7 Leaderboards and Recaps

- Weekly leaderboard per group ranks members by total hours, with a weekly champion crowned. Ties share the rank and the champion title
- Only time on goals the group shows counts: its common goal in common mode, or members' goals shared to it in individual mode
- A running session counts live on the leaderboard and weekly totals, not only once it ends
- Weeks run Monday to Sunday. The group admin sets one timezone when creating the group, defaulting to the admin's own, and the group leaderboard resets on that clock so every member's week ends at the same moment. The group's timezone can't be changed after creation. Personal dashboards use each user's own timezone
- A session that runs past Sunday midnight is split there: time before midnight counts toward the week it started in, and time after counts toward the new week
- Filter by goal or view all goals combined. The champion follows the filter, so each goal has its own champion
- Members can browse every past week back to the group's creation
- Members with no time that week are listed at the bottom without a rank
- A member who leaves a group drops off its leaderboards for every week, past weeks included
- Weekly recap (Sundays): hours logged, goals advanced, group champion, streak status, and projected finish dates
- Monthly recap with the same highlights and trends

### 4.8 Progress and Projected Finish Date

- Estimated completion date based on the user's pace, calculated from hours logged this session, this week, and this month
- Updates live as the user keeps working
- Message format: "If you keep going at this rate, you will finish by [date]"

### 4.9 Social and Motivation

- Notification when a friend goes live, with an option to join in
- Streaks for consecutive days or weeks of work
- Weekly hour targets, so the leaderboard is not the only measure
- Cheers and reactions on sessions and proof photos
- Group activity feed

## 5. Privacy and Security

Nothing about a person is visible until two users are connected, either by sharing a group or by accepting a friend request. Profiles do not show goals, hours, or photos to strangers.

- Default visibility: profiles visible only to people who share a group with the user; proof photos visible only to the group the session was logged to
- Per-goal visibility: Private, Groups, or Friends (section 4.3)
- Users can loosen or tighten defaults in settings
- Encrypted connections everywhere
- Row-level security in the database so users can only read data they are allowed to see
- Private photo storage with expiring links
- Full account and data deletion on request
- Rate limits on the app's own server actions (invites, invite links, goal saves, timer), stored in a database table

## 6. Platforms and Technical Approach

- Web app first, native iPhone and Android apps later from the same backend
- Frontend: Next.js (React), responsive design
- Backend: Supabase for authentication, Postgres, real-time status, and photo storage
- Mobile later: React Native or Expo, or a wrapped web app
- Notifications: Supabase functions with push or email
- Hosting: Vercel

## 7. Draft Data Model

| Entity | Key fields |
| --- | --- |
| users | id, username, display name, avatar, timezone, created date |
| groups | id, name, description, owner id, timezone, goal mode (individual or common), strict mode required, created date |
| group_members | group id, user id, role, joined date |
| connections | user id, user id, status |
| goals | id, user id or group id (exactly one; group id marks a common goal), title, target hours, deadline, visibility, strict mode, created date |
| goal_groups | goal id, group id |
| sessions | id, user id, goal id, started at, running since, paused at, ended at, duration seconds, end reason (stopped or expired), focus score, distraction count, photo url |
| session_stretches | id, session id, user id, goal id, started at, ended at (one row per running stretch; weeks count the part of each stretch inside them) |
| user_statuses | user id, state (locked_in, off_the_clock, resting), last updated |
| reactions | id, session id, user id, type |
| weekly_summaries | user id, group id, week start, total seconds, rank (optional cache; Phase 1 computes totals from sessions on read) |
| rate_limits | user id, action, window start, count |

## 8. Release Phases

**Phase 1: MVP**

- Accounts, usernames, timezone handling
- Groups with invites and the 25-member cap
- Goals with progress bar
- Start and stop timer with live status
- Session history, weekly totals, and leaderboard
- Privacy defaults and connection rules

**Phase 2: Engagement**

- Proof-of-work photos
- Projected finish date
- Weekly recap
- Streaks and weekly targets
- Friend-went-live notifications, cheers, and reactions

**Phase 3: Mobile and Focus**

- Native iPhone and Android apps
- Strict mode, focus score, and the lock-screen timer (Live Activity on iPhone, ongoing notification on Android)
- Monthly recaps, badges, and a "Most Focused" ranking
- UX redesign to make it app-worthy

## 9. Success Metrics

- Weekly active users per group
- Sessions logged per user per week
- Share of groups still active after four weeks
- Share of users who belong to more than one group

## 10. Decisions Made

| Topic | Decision |
| --- | --- |
| Week reset | Monday to Sunday. Group leaderboards use the group's timezone; personal views use the user's own timezone |
| Timezone | Defaults to device setting; any timezone selectable |
| Time integrity | Logged time is final and can't be edited; the 2-hour check-in, proof photos, and focus score keep sessions honest |
| Strict mode | Solo users can enable it for their own goals; group admins can require it for that group's goals only |
| Web behavior | Timer runs while the tab is open, with no distraction penalty |
| Goals across groups | One goal can be shared to multiple groups |
| Pricing | Free at launch |
| Group size | 25 members maximum |
| Privacy | Connection required to see anything; private by default |
| Group timezone | Admin picks one timezone at group creation, defaulting to the admin's own; group leaderboards reset on it |
| Focus score | Start at 100; app exit -7; pickup without exit -2; no stacking within 60 seconds; +3 per clean 25-minute Pomodoro; capped at 100 |
| Timer when app is left | Keeps running via Live Activity (iPhone) or ongoing notification (Android) |
| App name | LockdIn (one word, no E) |
| Status labels | Locked In, Off the Clock, Resting |
| Forgotten timers | "Still Lockd In?" pause every 2 hours of running; Resume gives another 2 hours, End stops it; unanswered pauses end after local midnight |
| Session editing | Not allowed; a finished session's time is final |
| Group goal mode | Admins choose individual goals or one common goal for the group |
| Group timezone changes | Locked after creation |
| Week boundary | A session running past Sunday midnight is split at midnight between the two weeks |
| Live leaderboard | Running sessions count toward the leaderboard and weekly totals |
| Champion | Follows the goal filter; ties share the title |
| Leaderboard history | Every week back to the group's creation |
| Leaving a group | Your time comes out of the common goal's total and you drop off every week's leaderboard |
| Goal visibility | Private, Groups, or Friends (accepted connections); no public option |
| Session history | Own sessions for yourself; group mates see sessions on goals shared to the group, all time |
| Rate limiting | Table-based limiter on server actions; no new dependency |

## 11. Open Questions

- Whether to apply for Apple's Screen Time entitlement before or after the web launch
- Future paid tier: what it would include

## 12. Build Guide for Claude Code

This section tells a coding agent exactly where to start. Product rules live in sections 1 to 11; CLAUDE.md holds the short version of the conventions below.

### 12.1 Stack Decisions

| Layer | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript everywhere | Strict mode on |
| Web app | Next.js (App Router) | React with routing and server code built in |
| Backend | Supabase | Auth, Postgres, Realtime, Storage |
| Hosting | Vercel | Connect the GitHub repo; every push deploys |
| Styling | Tailwind CSS | Fast to iterate on UX |
| Mobile (Phase 3) | Expo with React Native | Native modules only for strict mode, Live Activities, and app blocking |
| Notifications | Supabase Edge Functions | Push and email in Phase 2 |

### 12.2 Repository Layout

- /app: Next.js routes and pages
- /components: shared UI components
- /lib: Supabase client, helpers, focus score and projected finish date logic
- /supabase/migrations: all database schema changes as SQL files
- /docs: this PRD as markdown
- CLAUDE.md at the repo root

### 12.3 Phase 1 Build Order

1. Create the Next.js project, connect Supabase, and deploy an empty app to Vercel
2. Authentication: sign up, log in, username, timezone defaulting to the device
3. Database schema and row-level security policies for users, groups, group members, and connections
4. Groups: create, invite by username or link, 25-member cap, admin role and group timezone
5. Goals: create, target hours, visibility, share to groups, progress bar
6. Timer: start and stop, session saving, live status through Realtime (Locked In, Off the Clock, Resting), 2-hour "Still Lockd In?" check-in
7. Weekly totals and group leaderboard on the group's timezone, Monday to Sunday
8. Privacy pass: confirm every table enforces connection-based visibility
9. Leaderboard follow-ups: split sessions at the Monday reset, count running sessions live, champion per goal filter, full week history, lock group timezone after creation, subtract a leaver's time from the common goal
10. Session history (section 4.4)
11. Friends goal visibility (section 4.3)
12. Rate limits on server actions (section 5)

### 12.4 Conventions

- Every table gets row-level security before any feature uses it
- Schema changes only through migration files, never by hand in the dashboard
- Store all times in UTC and convert to a timezone only for display
- Session duration is calculated from start and end timestamps, never from a client-side counter alone
- Focus score rules (section 4.5) and projected finish date logic live in one tested module in /lib
- Photos go in a private storage bucket with expiring signed links
- Keep secrets in environment variables, never in the repo

### 12.5 Definition of Done for Phase 1

- Two test accounts in one group can see each other's live status and weekly hours
- A user who is not connected to someone cannot see their goals, sessions, or photos
- A connection sees only goals marked Friends, and their sessions; never Private or group-only goals
- Weekly leaderboard resets Monday at midnight in the group's timezone
- The app is deployed and usable on a phone browser
