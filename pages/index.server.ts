import { defineHandler } from "void";
import type { InferProps } from "void";
import { getUser } from "void/auth";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => {
  if (getUser()?.emailVerified) {
    return c.redirect("/app");
  }

  const initialNotice = c.req.query("notice") === "verification"
    ? c.req.query("error")
      ? { type: "error", text: "This verification link is invalid or expired. Request another verification email." } as const
      : { type: "status", text: "Email verified. You can now log in." } as const
    : null;
  return { initialNotice };
});
