import { defineAuth } from "void/auth";
import { sendEmail } from "void/email";
import { passwordLimits } from "./src/password-limits";

async function sendAccountLink(to: string, subject: string, message: string, url: string) {
  const result = await sendEmail({
    to,
    subject,
    text: `${message}\n\n${url}\n\nIf you didn't request this, you can ignore this email.`,
  });
  if (!result.ok) {
    // Do not expose delivery failures as an account-existence signal or log addresses or links.
    // oxlint-disable-next-line eslint/no-console
    console.error("Mixdrop could not send an account email.");
  }
}

export default defineAuth(({ defaults }) => ({
  ...defaults,
  emailAndPassword: {
    ...defaults.emailAndPassword,
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: passwordLimits.min,
    maxPasswordLength: passwordLimits.max,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, token, url }) => {
      // A URL fragment does not reach the page loader, access logs, or SSR props.
      const link = new URL("/reset-password", url);
      link.hash = new URLSearchParams({ token }).toString();
      return sendAccountLink(user.email, "Reset your Mixdrop password", "Use this link to choose a new password:", link.href);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: false,
    sendVerificationEmail: ({ user, url }) =>
      sendAccountLink(user.email, "Verify your Mixdrop email", "Use this link to verify your email address:", url),
  },
  verification: { ...defaults.verification, storeIdentifier: "hashed" },
  rateLimit: {
    ...defaults.rateLimit,
    storage: "database",
    customRules: {
      ...defaults.rateLimit?.customRules,
      "/sign-up/email": { window: 60, max: 5 },
      "/send-verification-email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
    },
  },
}));
