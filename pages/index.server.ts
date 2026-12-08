import { defineHandler, type InferProps } from "void";
import { getUser } from "void/auth";
import { z } from "zod";
import { authRequest } from "../src/auth-request";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../src/auth-policy";

export type Props = InferProps<typeof loader>;

const email = z.string().trim().email().max(254);
const password = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);

export const loader = defineHandler((c) => {
  if (getUser()?.emailVerified) return c.redirect("/app");
  const notice = c.req.query("notice");
  const notices: Record<string, string> = {
    verification: "If this address can register, check your inbox to verify your email.",
    resent: "If this account needs verification, a new link is on its way.",
    recovery: "If an account exists for this address, a password reset link is on its way.",
    verified: "Your email is verified. You can now log in.",
    reset: "Your password was changed. Log in with your new password.",
  };
  return {
    notice:
      !c.req.query("error") && notice && Object.hasOwn(notices, notice) ? notices[notice] : null,
    verificationError: Boolean(c.req.query("error")),
  };
});

export const actions = {
  signup: defineHandler.withValidator({
    body: z.object({ email, password }),
  })(async (c, { body }) => {
    await authRequest(
      c,
      "sign-up/email",
      {
        ...body,
        name: body.email,
        callbackURL: "/?notice=verified",
      },
      "Unable to create an account. Please try again.",
    );
    return c.redirect("/?notice=verification");
  }),
  login: defineHandler.withValidator({
    body: z.object({ email, password: z.string().min(1).max(MAX_PASSWORD_LENGTH) }),
  })(async (c, { body }) => {
    await authRequest(
      c,
      "sign-in/email",
      body,
      "Unable to log in. Check your credentials and verify your email.",
    );
    return c.redirect("/app");
  }),
  resend: defineHandler.withValidator({ body: z.object({ email }) })(async (c, { body }) => {
    await authRequest(
      c,
      "send-verification-email",
      {
        ...body,
        callbackURL: "/?notice=verified",
      },
      "Unable to request verification. Please try again.",
    );
    return c.redirect("/?notice=resent");
  }),
  recover: defineHandler.withValidator({ body: z.object({ email }) })(async (c, { body }) => {
    await authRequest(
      c,
      "request-password-reset",
      {
        ...body,
        redirectTo: "/reset-password",
      },
      "Unable to request a reset. Please try again.",
    );
    return c.redirect("/?notice=recovery");
  }),
};
