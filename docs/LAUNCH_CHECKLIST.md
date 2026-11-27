# Launch checklist

Things deliberately postponed during the build that must be done before real users sign up.

## Email (decided 2026-11-27: confirmation stays off until a domain is ready)

- [ ] Buy or choose a domain to send email from
- [ ] Create an account with an email provider (e.g. Resend or Postmark) and verify the domain
- [ ] Supabase: Authentication > Emails > SMTP Settings: connect the provider
- [ ] Supabase: Authentication > Sign In / Providers > Email: turn **Confirm email** back on
- [ ] Supabase: Authentication > Emails > Confirm signup: set the link to
      `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email` so links work on any device
- [ ] Test: sign up on the live site, confirm from a different device, land on onboarding

Why: Supabase's built-in sender allows only a few emails per hour and may not deliver to
addresses outside the Supabase team. The app already supports confirmation on or off.

## Security

- [ ] Leaked-password protection (decided 2026-11-27: skipped for now). Options when revisited:
      Supabase's built-in setting (paid plans), or an app-side check against the
      Have I Been Pwned range API (sends only a 5-character hash prefix)

## Phase 1 features from the PRD not yet built

- [ ] Account deletion that removes all of a user's data (PRD 4.1, 5)
- [ ] Profile settings: change timezone, display name (PRD 4.1 "manual override")
- [ ] Profile photo (PRD 4.1; private bucket with expiring signed links per CLAUDE.md)
- [ ] Password reset ("Forgot password?")
- [ ] Friend requests UI (the `connections` table and privacy rules exist; no screens yet)

## Already done (for reference)

- Password rules enforced in Supabase: 8+ characters with lowercase, uppercase, digits, symbols
- Site URL and redirect URLs set for the Vercel domain and localhost
- Row-level security on every table; database tests in `supabase/tests`
