# LockdIn

LockdIn is a social accountability and goal-tracking app. Users start and stop a timer toward a goal, friends in shared groups see who is working live, and weekly leaderboards rank hours. Think Strava for anything you are working toward.

The full product spec is in /docs/PRD.md. Read it before building any feature. If this file and the PRD disagree, ask before proceeding.

## Stack

- TypeScript (strict), Next.js App Router, Tailwind CSS
- Supabase: Auth, Postgres, Realtime, Storage
- Hosting on Vercel
- Mobile later with Expo and React Native

## Core rules

- Statuses are exactly: Locked In, Off the Clock, Resting
- Weeks run Monday to Sunday. Group leaderboards use the group's timezone, set by the admin at creation and locked after. A session running past Sunday midnight is split between the two weeks. Personal views use the user's own timezone
- Maximum 25 members per group
- Nothing about a user is visible to others until they share a group or are connected. Goals also have their own visibility setting: Private, Groups, or Friends (accepted connections). No public option
- One goal can be shared to many groups; its hours count once
- Strict mode follows the goal, not the person. Solo users can turn it on for their own goals; a group admin can require it only for that group's goals
- Focus score: start at 100, cap at 100. Leaving the app costs 7. A pickup without leaving costs 2. A pickup and an app exit within 60 seconds count as one distraction at the higher penalty. Every clean 25 minutes earns back 3
- The timer keeps running when the app is left (Live Activity on iPhone, ongoing notification on Android)
- Leaderboard ranks by hours. Focus score is shown separately
- Logged time is final: a finished session's duration can't be edited
- "Still Lockd In?": after 2 hours of running, the timer pauses at the 2-hour mark. Resume gives another 2 hours; End stops the session; an unanswered pause ends after the user's local midnight, keeping only pre-pause time
- Groups have a goal mode set by admins: individual (members share their own goals) or common (one group goal everyone logs time toward)

## Conventions

- Enable row-level security on every table before any feature uses it
- Schema changes only through files in /supabase/migrations
- Store all times in UTC; convert for display only
- Compute session duration from start and end timestamps
- Keep focus score and projected finish date logic in one tested module in /lib
- Photos go in a private bucket with expiring signed links
- Secrets live in environment variables, never in the repo
- Ask before adding a new dependency

## Testing (keep it fast)

- While working: run only the unit tests related to the files you changed (`npx vitest run <path>`) and lint.
- Run `npm run test:db` only when a migration or SQL function changed.
- Run e2e tests (`test:e2e`, `test:e2e:flows`) and `npm run build` once at the end of a step, before committing, not after every change.
- Run e2e on the desktop project only during a step (`--project=desktop`); run both desktop and mobile once per phase or before a deploy.
- Never skip the database tests when privacy or RLS rules change.

## Current phase

Phase 2 (Engagement), started 2026-12-08: proof-of-work photos, projected finish date, weekly recap, streaks and weekly targets, friend-went-live notifications, cheers and reactions (PRD section 8), plus an app-ready UX pass. Phase 1 is complete. Phase 2 build order and decisions are in docs/DECISIONS-PENDING.md. Do not build Phase 3 features (native apps, strict mode, focus score) yet.
