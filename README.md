# Mixdrop

Guests can use the landing page to register, sign in, resend verification, or request a password reset. Only signed-in users with verified email can access the member area or its data.

## Local development

Use Node.js 24.22+ or 26.12+ and pnpm:

```sh
pnpm install --frozen-lockfile
MIXDROP_EMAIL_FROM='Mixdrop <noreply@example.invalid>' pnpm dev
```

Void captures verification and reset messages in its local inbox; it does not send them out. Open the inbox link printed at startup, and keep its access token private.

`pnpm test` runs the auth flows against a temporary local Worker and D1 database. Run `pnpm exec vp lint`, `pnpm exec tsc --noEmit`, and `pnpm build` to check the rest of the project.

## Cloudflare deployment prerequisites

Public signup requires sending email to arbitrary recipients, not just pre-approved addresses. Before merging the authentication change:

1. Onboard a domain you control to Cloudflare Email Sending on a **Workers Paid** account. Complete Cloudflare's DNS checks and configure SPF, DKIM, and DMARC.
2. Set the `MIXDROP_EMAIL_FROM` GitHub Actions repository variable to a sender on that domain, for example `Mixdrop <noreply@mail.example.com>`. The Cloudflare deploy token also needs **Zone Read** and **Email Sending Edit** for that zone.
3. Using the same sender in the local shell, run `pnpm exec void email setup --platform cloudflare` and verify readiness with `pnpm exec void email status --platform cloudflare`. Commit the resulting `void.lock.json` binding configuration before merging.

CI deploys on pushes to `main` and uses `--require-email` to stop instead of deploying without email. Void applies the checked-in D1 auth migration and provisions `BETTER_AUTH_SECRET` if it is missing. See [Void's Cloudflare email setup guide](https://void.cloud/guide/email/domains#your-own-cloudflare-account).
