import type { CloudContext } from "void";
import { getAuth } from "void/auth";
import { HTTPException } from "hono/http-exception";

type AuthEndpoint =
  | "sign-up/email"
  | "sign-in/email"
  | "send-verification-email"
  | "request-password-reset"
  | "reset-password"
  | "sign-out";

export async function authRequest(
  c: CloudContext,
  endpoint: AuthEndpoint,
  body: object,
  errorMessage: string,
) {
  const headers = new Headers(c.req.raw.headers);
  headers.set("content-type", "application/json");
  headers.delete("content-length");
  // The HTTP handler enforces Better Auth's rate limits; direct server API calls do not.
  const response = await getAuth(c).handler(
    new Request(new URL(`/api/auth/${endpoint}`, c.req.url), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  for (const cookie of response.headers.getSetCookie()) {
    c.header("Set-Cookie", cookie, { append: true });
  }
  if (response.status === 429) {
    const retryAfter = response.headers.get("retry-after");
    if (retryAfter) c.header("Retry-After", retryAfter);
    throw new HTTPException(429, { message: "Too many attempts. Please wait and try again." });
  }
  if (!response.ok) {
    throw new HTTPException(response.status >= 500 ? 503 : 400, { message: errorMessage });
  }
}
