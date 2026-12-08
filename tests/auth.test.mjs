import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chdir, cwd, env } from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { createServer } from "vite";

function sessionCookie(response) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith("better-auth.session_token="));
  assert(cookie, "successful sign-in must produce a session cookie");
  assert(cookie.includes("HttpOnly"));
  return cookie.split(";", 1)[0];
}

void test("email auth and server-side access rules", { timeout: 60_000 }, async (t) => {
  const project = cwd();
  const root = await mkdtemp(join(tmpdir(), "mixdrop-auth-test-"));
  t.after(async () => {
    chdir(project);
    await rm(root, { recursive: true, force: true });
  });

  // No dotenv or lock configuration from the development checkout is copied.
  for (const file of [
    "auth.ts", "db", "package.json", "pages", "public", "routes", "src",
    "tsconfig.json", "vite.config.ts", "void.config.ts",
  ]) {
    await cp(join(project, file), join(root, file), { recursive: true });
  }
  await symlink(join(project, "node_modules"), join(root, "node_modules"), "junction");
  chdir(root);
  env.MIXDROP_EMAIL_FROM = "Mixdrop <noreply@example.invalid>";
  const server = await createServer({
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  t.after(async () => server.close());
  await server.listen();
  const address = server.httpServer?.address();
  assert(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  const inboxToken = await readFile(join(root, ".void", "dev-trigger-token"), "utf8");
  const email = "member@example.invalid";
  const newPassword = "new-local-test-password";
  const password = "initial-local-test-password";

  function request(path, options) {
    return fetch(new URL(path, origin), { redirect: "manual", ...options });
  }

  function post(path, body, cookie) {
    const headers = new Headers({ "Content-Type": "application/json", Origin: origin });
    if (cookie) {
      headers.set("Cookie", cookie);
    }
    return request(path, { method: "POST", headers, body: JSON.stringify(body) });
  }

  async function emailLink(subject) {
    const headers = { "x-void-dev-trigger": inboxToken.trim() };
    for (let attempt = 0; attempt < 30; attempt++) {
      const inbox = await request("/__void/inbox", { headers });
      assert.equal(inbox.status, 200);
      const list = await inbox.text();
      const entry = list.matchAll(/href="(\/__void\/inbox\/[^?"/]+)\?[^"]*">([^<]+)<\/a>/g)
        .find((match) => match[2] === subject);
      if (entry) {
        const message = await request(entry[1], { headers });
        assert.equal(message.status, 200);
        const html = await message.text();
        assert(html.includes(email), "mail must target the signup address");
        const link = html.match(/<pre>[\s\S]*?\n(https?:\/\/[^\s<]+)/)?.[1];
        assert(link, "email must have an action link");
        const url = new URL(link.replaceAll("&amp;", "&"));
        assert(url.origin === origin, "account links must point at the local application");
        return url;
      }
      await delay(100);
    }
    assert.fail(`Expected a captured email: ${subject}`);
  }

  async function signIn(secret) {
    return post("/api/auth/sign-in/email", { email, password: secret });
  }

  await t.test("guests can only reach the landing and authentication pages", async () => {
    const landing = await request("/");
    assert.equal(landing.status, 200);
    const html = await landing.text();
    assert(html.includes("Create an account"));
    assert(!html.includes("Add message"));
    const app = await request("/app");
    assert.equal(app.status, 302);
    assert.equal(app.headers.get("Location"), "/");
    const action = await post("/app", { text: "Guest should not be able to post" });
    assert.equal(action.status, 303);
    assert.equal(action.headers.get("Location"), "/");
    assert.equal((await request("/api/hello")).status, 401);
  });

  let firstSession = "";
  await t.test("signup does not authenticate until the email is verified", async () => {
    const signup = { name: "Test Member", email, callbackURL: "/?notice=verification" };
    assert.equal((await post("/api/auth/sign-up/email", { ...signup, password: "too-short" })).status, 400);
    const result = await post("/api/auth/sign-up/email", { ...signup, password });
    assert.equal(result.status, 200);
    assert.equal(result.headers.getSetCookie().length, 0);
    assert.equal((await signIn(password)).status, 403);

    const resend = await post("/api/auth/send-verification-email", { email, callbackURL: signup.callbackURL });
    const unknown = await post("/api/auth/send-verification-email", {
      email: "unknown@example.invalid", callbackURL: signup.callbackURL,
    });
    assert.equal(resend.status, 200);
    assert.equal(unknown.status, 200);
    assert.deepEqual(await resend.json(), await unknown.json(), "resend must not disclose account existence");
    const link = await emailLink("Verify your Mixdrop email");
    const verified = await request(link);
    assert.equal(verified.status, 302);
    assert.equal(verified.headers.getSetCookie().length, 0);
    const returnTo = verified.headers.get("Location");
    assert(returnTo);
    assert((await (await request(returnTo)).text()).includes("Email verified. You can now log in."));
    const resultAfterVerification = await signIn(password);
    assert.equal(resultAfterVerification.status, 200);
    firstSession = sessionCookie(resultAfterVerification);
    const headers = { Cookie: firstSession };
    const app = await request("/app", { headers });
    assert.equal(app.status, 200);
    assert.equal(app.headers.get("Cache-Control"), "no-store");
    assert((await app.text()).includes("Signed in as"));
    assert.equal((await request("/api/hello", { headers })).status, 200);
  });

  await t.test("password reset works once and revokes previous sessions", async () => {
    const redirectTo = "/reset-password";
    const unknown = await post("/api/auth/request-password-reset", { email: "unknown@example.invalid", redirectTo });
    const reset = await post("/api/auth/request-password-reset", { email, redirectTo });
    assert.equal(reset.status, 200);
    assert.equal(unknown.status, 200);
    assert.deepEqual(await unknown.json(), await reset.json(), "reset requests must not disclose account existence");
    const url = await emailLink("Reset your Mixdrop password");
    assert.equal(url.pathname, redirectTo);
    assert.equal(url.search, "", "reset token must not be sent to the page loader");
    const token = new URLSearchParams(url.hash.slice(1)).get("token");
    assert(token);
    const page = await request(url);
    assert.equal(page.headers.get("Referrer-Policy"), "no-referrer");
    assert.equal(page.headers.get("Cache-Control"), "no-store");
    const html = await page.text();
    assert(html.includes("Reset your password"));
    assert(!html.includes(token), "SSR must not include the reset token in the document");

    const update = { token, newPassword };
    assert.equal((await post("/api/auth/reset-password", update)).status, 200);
    assert.equal((await post("/api/auth/reset-password", update)).status, 400);
    assert.equal((await request("/api/hello", { headers: { Cookie: firstSession } })).status, 401);
    assert.equal((await signIn(password)).status, 401);
    const result = await signIn(newPassword);
    assert.equal(result.status, 200);
    const cookie = sessionCookie(result);
    assert.equal((await post("/api/auth/sign-out", {}, cookie)).status, 200);
    assert.equal((await request("/api/hello", { headers: { Cookie: cookie } })).status, 401);
  });
});
