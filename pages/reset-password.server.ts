import { defineHandler } from "void";
import { z } from "zod";
import { authRequest } from "../src/auth-request";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../src/auth-policy";

export const action = defineHandler.withValidator({
  body: z
    .object({
      token: z.string().min(1).max(2048),
      password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
      confirmation: z.string(),
    })
    .refine((body) => body.password === body.confirmation, {
      path: ["confirmation"],
      message: "Passwords must match.",
    }),
})(async (c, { body }) => {
  await authRequest(
    c,
    "reset-password",
    {
      token: body.token,
      newPassword: body.password,
    },
    "This reset link is invalid or expired. Request a new one from the landing page.",
  );
  return c.redirect("/?notice=reset");
});
