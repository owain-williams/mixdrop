import { HTTPException } from "hono/http-exception";
import { requireAuth } from "void/auth";

export function requireVerifiedUser(
  context: Parameters<typeof requireAuth>[0],
  options?: Parameters<typeof requireAuth>[1],
) {
  const user = requireAuth(context, options);
  if (!user.emailVerified) {
    throw new HTTPException(403);
  }
  return user;
}
