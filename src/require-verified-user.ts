import type { CloudContext } from "void";
import { requireAuth } from "void/auth";
import { HTTPException } from "hono/http-exception";

export function requireVerifiedUser(c: CloudContext, throwRedirect?: string) {
  const user = requireAuth(c, { throwRedirect });
  if (!user.emailVerified) {
    throw new HTTPException(403, { message: "Verify your email before continuing." });
  }
  return user;
}
