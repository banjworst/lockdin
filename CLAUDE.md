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
- Weeks run Monday to Sunday. Group leaderboards use the group's timezone, set by the admin. Personal views use the user's own timezone
- Maximum 25 members per group
- Nothing about a user is visible to others until they share a group or are connected. Goals also have their own visibility setting
- One goal can be shared to many groups; its hours count once
- Strict mode follows the goal, not the person. Solo users can turn it on for their own goals; a group admin can require it only for that group's goals
- Focus score: start at 100, cap at 100. Leaving the app costs 7. A pickup without leaving costs 2. A pickup and an app exit within 60 seconds count as one distraction at the higher penalty. Every clean 25 minutes earns back 3
- The timer keeps running when the app is left (Live Activity on iPhone, ongoing notification on Android)
- Leaderboard ranks by hours. Focus score is shown separately

## Conventions

- Enable row-level security on every table before any feature uses it
- Schema changes only through files in /supabase/migrations
- Store all times in UTC; convert for display only
- Compute session duration from start and end timestamps
- Keep focus score and projected finish date logic in one tested module in /lib
- Photos go in a private bucket with expiring signed links
- Secrets live in environment variables, never in the repo
- Ask before adding a new dependency

## Commands

- npm run dev: start the local dev server
- npm run build: production build
- npm run lint: lint the code
- npm test: run tests

## Current phase

Phase 1 (MVP): accounts, groups, goals, timer with live status, weekly totals, leaderboard, privacy rules. See section 12.3 of the PRD for the build order. Do not build Phase 2 or 3 features yet.
