# Mixdrop

## Development

- Use Node.js 24.22+ or 26.12+ and pnpm.
- Run `pnpm install --frozen-lockfile`, then `pnpm dev`.
- Open the local URL printed by Vite. Account mail stays in Void's local captured inbox; no real mail is sent.
- Treat the inbox URL and `.void/dev-trigger-token` as credentials. Do not publish them.

Anyone can register with an email address and a 12–128 character password. Verify the email before logging in. Verified members can read and post shared messages at `/app`.

## Verification

- `pnpm test` exercises an isolated local Worker, D1 database and captured email.
- `pnpm exec vp lint` and `pnpm exec tsc --noEmit` check source code.
- Supply `MIXDROP_EMAIL_FROM` in the build environment, then run `pnpm build`.

## Production email prerequisite

Sender setup is deliberately deferred. Do not release authentication until verification and password-reset mail can be delivered.

1. Choose a sender address on a Cloudflare zone or mail subdomain you own. Keep existing inbound mail with its current provider.
2. Enable Workers Paid and complete Cloudflare Email Sending onboarding. Configure SPF, DKIM and DMARC for the sender domain.
3. Set `MIXDROP_EMAIL_FROM` in the build environment to that sender. Set the same GitHub Actions repository variable.
4. Ensure the deployment token has Zone Read and Email Sending Edit in addition to its existing deployment permissions. Do not put tokens in source files.
5. Run `pnpm exec void email setup --platform cloudflare`, then `pnpm exec void email status --platform cloudflare`. Commit the resulting `void.lock.json` binding configuration.
6. Deploy with `pnpm exec void deploy --platform cloudflare --require-email` and verify real delivery separately.

The production build rejects a missing sender. CI requires email readiness rather than silently deploying without mail. This change does not provision a domain, modify DNS, upgrade a plan, or deploy.

## Authentication design

See [the approved authentication spec](specs/and-64-auth.md). Password-reset links expire after 30 minutes and revoke existing sessions. Verification links expire after one hour. Account emails run as Worker background work so provider latency does not delay recovery responses.
