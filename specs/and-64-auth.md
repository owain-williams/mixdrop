# AND-64: Email and password authentication

## Summary

Allow anyone to register and sign in with email and password. Require a verified email address before a user can access application data. Use Void-managed Better Auth, the existing D1 database, and Cloudflare Email Sending. This spec and its implementation use a new branch from `main`; leave PR #1 and its branch unchanged.

Issue: [AND-64](https://linear.app/andersdigital/issue/AND-64/add-auth).

## Product behavior

1. `/` remains public. Replace the starter content with a Mixdrop landing page and sign-up, login, forgot-password, and verification-resend forms. Do not load or render messages for guests. Authentication and account-recovery endpoints remain public to support these flows; static assets remain public.
2. Anyone can register with an email address and password. Do not require an invitation, organization, or separate display name. Send a verification link and show instructions to check email. Registration does not grant member access.
3. Verification marks the email address as verified. On success, return to the landing page with a confirmation and require the user to log in. An invalid or expired link shows an error and a way to request a new verification email. An unverified account cannot log in or use member endpoints.
4. A verified user can log in and reach `/app`. Move the existing message list and posting form there without adding message ownership or changing their shared-member behavior. Keep the existing 1–1000 character message validation. Show the signed-in email address and a logout action.
5. Guests requesting `/app` are redirected to `/`. Unauthenticated application API requests receive `401`; authenticated but unverified requests receive `403`. Reject unauthenticated or unverified message writes before querying the messages table. Browser redirects do not replay rejected writes.
6. Forgot-password and verification-resend forms show the same confirmation for eligible, unknown, and ineligible addresses. Do not disclose account existence through provider errors or email delivery latency. Return a generic sign-up confirmation for an already registered address. Invalid credentials show a login error without revealing which field is wrong.
7. A reset email opens `/reset-password` with a secret token in the URL fragment, not the request query. Show password and confirmation inputs. A valid single-use token changes the password and revokes existing sessions. Require a new login. Missing, expired, or reused tokens show a recovery link and never change the password.
8. Logout invalidates the session and returns to `/`. Protected pages, data requests, and writes remain inaccessible when called directly after logout. Forms have labels, visible success/error messages, appropriate password autocomplete, and disabled submit buttons while pending. Preserve usability on narrow screens.

## Technical design

### Current application

- `pages/index.server.ts` currently exposes the message loader and insert action without authentication.
- `pages/index.tsx` renders the Void starter, its message data, and the posting form.
- `routes/api/hello.ts` is public. Protect it as an existing non-landing application endpoint.
- `db/schema.ts` contains only the shared `messages` table.
- `.github/workflows/void-deploy.yml` deploys direct to Cloudflare on pushes to `main`.
- `package.json` has no working test command. `tsconfig.json` must include new root authentication configuration.

### Authentication and persistence

- Add root `auth.ts` with `defineAuth` from `void/auth`. Spread Void's defaults and keep email/password as the only provider.
- Require email verification. Disable automatic sign-in after registration, verification, and password reset.
- Use Better Auth's password hashing, session cookies, token generation, token validation, and origin checks. Do not implement a second credential or session store.
- Set password bounds to 12–128 characters. Use one-hour verification links and 30-minute reset links. Revoke sessions on reset.
- Keep Better Auth's default session duration and refresh behavior. Use database-backed rate limits so counts survive Worker instance changes. Keep the default login limits; limit registration to five requests per minute and verification/reset requests to three per minute per client IP.
- Keep callback destinations inside this app. Do not trust a user-supplied external return URL.
- Generate auth tables and rate-limit tables with `void db generate`. Commit the migration and its generated metadata. Keep existing messages intact; do not duplicate generated auth tables in `db/schema.ts`.
- Extend `tsconfig.json` to check `auth.ts` and any new root configuration. Do not edit generated `.void` files.

### Server boundaries and pages

- Keep the landing loader public and free of message reads. Use Void page actions and the React `Form`/`useForm` APIs for form state and server validation.
- Call Better Auth through `getAuth(c).api` for account actions. Let Void forward session cookies. Redirect after session changes so the next request reads the new session.
- Add `pages/app.server.ts` and `pages/app.tsx`. Check authentication and `emailVerified` in both the loader and message action. Apply the same check in `routes/api/hello.ts`; hiding UI alone is not access control.
- Add `pages/reset-password.server.ts` and `pages/reset-password.tsx`. Build the emailed reset link from the hook's token and the trusted local page URL, rather than emailing a token-bearing server redirect. Read the fragment on the client and send the token only in the reset submission body. Keep it out of rendered props, logs, analytics, and error messages. Remove it from browser history after completion.
- Preserve Void's signed-in `Cache-Control: no-store` behavior. Keep same-origin actions and default trusted-origin protections.

### Email and deployment

- Send verification and reset messages through `void/email`. Schedule delivery with a supported request-lifetime background mechanism so account-recovery response latency does not wait for the provider. Log delivery failure without email addresses, passwords, or account tokens.
- Use Void's captured local inbox for development and verification. Never send real mail during automated or browser tests. Restrict access to the inbox token; do not include its URLs or credentials in published proof.
- The user explicitly deferred sender setup until deployment. Do not invent a production address, provision a domain, alter DNS, upgrade an account, or deploy during this change.
- Read the production sender from the build environment (`MIXDROP_EMAIL_FROM`) into `void.config.ts`. Allow an explicit `.invalid` sender only during local development, never as a production fallback.
- Document the release prerequisite in `README.md`: choose the sender, enable Workers Paid and Email Sending for its domain, configure SPF/DKIM/DMARC, run `void email setup --platform cloudflare`, check `void email status --platform cloudflare`, and commit the resulting `void.lock.json` binding setup.
- Pass the sender repository variable to CI and deploy with `--require-email`. Missing sender or email readiness must stop deployment rather than release broken verification/reset flows. Email setup remains a prerequisite for a production release, not a completed deliverable of this PR.

## Decisions

- **New work versus existing PR:** The user chose “Leave the existing PR alone and continue authentication.” Use a separate PR and do not cherry-pick or revise the excluded branch.
- **Registration:** The user chose “Anyone can register.” Invite-only and organization-restricted access are out of scope.
- **Authentication:** The user chose “Void’s built-in Better Auth with the existing D1 database.” A hosted identity service would add an external account store and service dependency.
- **Email:** The user chose “Cloudflare Email Sending” and “Defer sender setup until deployment.” An external email provider is not part of this implementation.
- **Spec:** The user chose “Yes, prepare a spec for approval.” This document requires approval before implementation.

## Proposed defaults for approval

These details were not individually selected by the user. Approval of this revision accepts them:

- Put account forms on the landing page and existing member functionality at `/app`.
- Use the email address for Better Auth's required internal name field; do not add a public profile feature.
- Require a separate login after verification or reset; do not trade account recovery for an automatic session.
- Use the password bounds, token lifetimes, and rate limits in this design. Keep the auth library's default session lifetime.
- Keep messages shared among verified members. Do not introduce per-user ownership or migrate message content.

## Out of scope

- Social login, passwordless login, MFA, invitations, organizations, roles, profile editing, account deletion, and administrative account management.
- Production email provisioning, DNS changes, payment-plan changes, deployment, or claiming real inbox delivery.
- Changes to PR #1, its branch, or unrelated automation PR #2.

## Validation criteria

- **HTTP integration tests (`pnpm test`):** Start an isolated local Void Worker/D1 instance and capture mail. Prove guest denial for member HTML/data/action/API paths, registration, duplicate registration, unverified denial, fresh resend delivery, verification, verified login, message read/write, invalid login, and logout. Assert no message read or write succeeds without a verified session.
- **Recovery tests (`pnpm test`):** Prove generic recovery confirmations, reset with a captured link, session revocation, old-password rejection, new-password login, and invalid/expired/reused token rejection. Check password bounds and cross-origin action rejection. Verify email submission runs outside the response's awaited delivery path. Use distinct test cases only for independent failure modes.
- **Persistence:** Apply the checked-in migrations to a fresh local database. Confirm auth/rate-limit tables exist and the existing message schema/data survives. Include this check in the integration setup.
- **Static checks:** Run `pnpm exec vp lint`, `pnpm exec tsc --noEmit`, and `pnpm build` with a supported Node version. Confirm a production build without a sender fails clearly; use a non-deliverable test sender for build-only checks. Run the applicable formatter last.
- **UI proof:** After a successful build, use the computer-use tool and local captured email to record signup → unverified rejection → resend → verification → login → member posting → password reset → login → logout. Include a narrow-screen check and expired/invalid-link states. Attach the video and relevant screenshots to the implementation PR description; never commit proof media or expose token-bearing links.
- **Release guard:** Confirm the deploy workflow requires the sender and `--require-email`. Document that production delivery/setup has not been exercised. Do not deploy to satisfy this check.
