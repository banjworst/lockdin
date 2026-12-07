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
- [ ] Supabase: Authentication > Emails > Reset password: set the link to
      `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery` (the app's redirect
      already carries `?next=/reset-password`, hence `&`) so reset links work on any device
- [ ] Supabase: Authentication > URL Configuration: make sure `/auth/confirm` on the live
      domain is allowed with query strings (e.g. `https://<domain>/auth/confirm**`)
- [ ] Test "Forgot password?" on the live site once SMTP is connected (the built-in
      sender only delivers to the Supabase team's own addresses)

Why: Supabase's built-in sender allows only a few emails per hour and may not deliver to
addresses outside the Supabase team. The app already supports confirmation on or off.

## Security

- [ ] Leaked-password protection (decided 2026-11-27: skipped for now). Options when revisited:
      Supabase's built-in setting (paid plans), or an app-side check against the
      Have I Been Pwned range API (sends only a 5-character hash prefix)

## Phase 1 features from the PRD not yet built

- [x] Account deletion that removes all of a user's data (PRD 4.1, 5): Settings > Danger zone
- [x] Profile settings: change timezone, display name (PRD 4.1 "manual override")
- [x] Profile photo (PRD 4.1; private bucket with expiring signed links per CLAUDE.md)
- [x] Password reset ("Forgot password?"); emails still need SMTP (see Email above)
- [ ] Friend requests UI (the `connections` table and privacy rules exist; no screens yet)

## Already done (for reference)

- Password rules enforced in Supabase: 8+ characters with lowercase, uppercase, digits, symbols
- Site URL and redirect URLs set for the Vercel domain and localhost
- Row-level security on every table; database tests in `supabase/tests`

## Web push (pulled forward from Phase 2; built 2026-12-07)

Production setup, once (none of these values go in the repo):

- [ ] Generate a VAPID key pair (P-256, as JWKs) and a random send secret
- [ ] `supabase secrets set PUSH_SEND_SECRET=... VAPID_KEYS='{"publicKey":...,"privateKey":...}' VAPID_SUBJECT=https://<domain>`
- [ ] `supabase functions deploy send-push` (its config turns off the JWT check; it checks the send secret)
- [ ] In the production database (SQL editor):
      `select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push', 'push_function_url');`
      `select vault.create_secret('<the same send secret>', 'push_send_secret');`
- [ ] Vercel: set `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the public key, base64url) and redeploy
- [ ] Add a proper app icon (192px and 512px PNGs) to `app/manifest.ts`; it only has the favicon now
- [ ] Test on a phone: turn notifications on, start a session, let it reach the 2-hour check-in
