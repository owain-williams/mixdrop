import { defineAuth } from "void/auth";
import { sendAccountLink } from "./src/account-email";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./src/auth-policy";

export default defineAuth(({ defaults }) => ({
  ...defaults,
  appName: "Mixdrop",
  verification: { storeIdentifier: "hashed" },
  emailAndPassword: {
    ...defaults.emailAndPassword,
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, token, url }) => {
      const link = new URL("/reset-password", url);
      link.hash = new URLSearchParams({ token }).toString();
      await sendAccountLink(
        user.email,
        "Reset your Mixdrop password",
        `Choose a new password within 30 minutes:\n\n${link.href}\n\nIf you did not request this, ignore this email.`,
      );
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendAccountLink(
        user.email,
        "Verify your Mixdrop email",
        `Verify your email within one hour:\n\n${url}\n\nIf you did not create this account, ignore this email.`,
      );
    },
  },
  rateLimit: {
    ...defaults.rateLimit,
    enabled: true,
    storage: "database",
    customRules: {
      "/sign-up/email": { window: 60, max: 5 },
      "/send-verification-email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
    },
  },
}));
