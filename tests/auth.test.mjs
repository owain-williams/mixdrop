import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { cp, mkdtemp, readFile, readdir, rm, symlink } from "node:fs/promises";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const root = resolve(import.meta.dirname, "..");
const email = "member@example.test";
const password = "a-long-test-password";
let directory;
let server;
let origin;
let inboxToken;

function sql(statement) {
  return JSON.parse(
    execFileSync("pnpm", ["exec", "void", "db", "execute", "--json", statement], {
      cwd: directory,
      env: { ...process.env, NODE_ENV: "development" },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  )[0].results;
}

function client() {
  const cookies = new Map();
  return async (path, body, extraHeaders = {}) => {
    const response = await fetch(new URL(path, origin), {
      method: body === undefined ? "GET" : "POST",
      redirect: "manual",
      headers: {
        origin,
        cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...extraHeaders,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const value of response.headers.getSetCookie()) {
      const [key, ...parts] = value.split(";")[0].split("=");
      cookies.set(key, parts.join("="));
    }
    return response;
  };
}

async function inbox() {
  const response = await fetch(`${origin}/__void/inbox/`, {
    headers: { "x-void-dev-trigger": inboxToken },
  });
  assert.equal(response.status, 200);
  const html = await response.text();
  return [...html.matchAll(/href="\/__void\/inbox\/([^/?"]+)\?[^"]*">([^<]+)<\/a>/g)].map(
    (match) => ({ id: match[1], subject: match[2] }),
  );
}

async function emailLink(subject, previousIds = []) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const messages = await inbox();
    const message = messages.find(
      (item) => item.subject === subject && !previousIds.includes(item.id),
    );
    if (message) {
      const response = await fetch(`${origin}/__void/inbox/${message.id}/raw`, {
        headers: { "x-void-dev-trigger": inboxToken },
      });
      const raw = (await response.text()).replace(/=\r?\n/g, "").replace(/=3D/g, "=");
      const url = raw.match(/https?:\/\/[^\s<>]+/);
      assert.ok(url, "Captured account email contains a link");
      return new URL(url[0]);
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  assert.fail("A new account email was not captured");
}

before(
  async () => {
    directory = await mkdtemp(resolve(tmpdir(), "mixdrop-auth-"));
    for (const name of [
      "auth.ts",
      "src",
      "pages",
      "routes",
      "db",
      "public",
      "vite.config.ts",
      "void.config.ts",
      "tsconfig.json",
      "package.json",
      "pnpm-workspace.yaml",
    ]) {
      await cp(resolve(root, name), resolve(directory, name), { recursive: true });
    }
    await symlink(resolve(root, "node_modules"), resolve(directory, "node_modules"));
    execFileSync("pnpm", ["exec", "void", "db", "migrate"], {
      cwd: directory,
      env: { ...process.env, NODE_ENV: "development" },
      stdio: "pipe",
    });
    sql("INSERT INTO messages (text) VALUES ('existing shared message')");
    const portServer = createServer().listen(0, "127.0.0.1");
    await once(portServer, "listening");
    const { port } = portServer.address();
    await new Promise((done) => portServer.close(done));
    origin = `http://127.0.0.1:${port}`;
    server = spawn(
      "pnpm",
      ["exec", "vp", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
      {
        cwd: directory,
        env: { ...process.env, NODE_ENV: "development", NO_COLOR: "1" },
        stdio: "pipe",
        detached: true,
      },
    );
    let output = "";
    server.stdout.on("data", (chunk) => {
      output += chunk;
    });
    server.stderr.on("data", (chunk) => {
      output += chunk;
    });
    for (let attempt = 0; attempt < 120; attempt++) {
      if (server.exitCode !== null)
        throw new Error(
          `Local Worker exited (${server.exitCode}): ${output.replace(/token=[^\s]+/g, "token=[redacted]")}`,
        );
      try {
        const response = await fetch(origin);
        if (response.ok) {
          inboxToken = (
            await readFile(resolve(directory, ".void/dev-trigger-token"), "utf8")
          ).trim();
          return;
        }
      } catch {}
      await new Promise((done) => setTimeout(done, 250));
    }
    throw new Error("Local Worker did not become ready");
  },
  { timeout: 60_000 },
);

after(async () => {
  if (server?.pid) process.kill(-server.pid, "SIGTERM");
  if (directory) await rm(directory, { recursive: true, force: true });
});

beforeEach(() => sql("DELETE FROM rateLimit"));

test("auth migration preserves messages and creates account storage", async () => {
  const database = new DatabaseSync(":memory:");
  try {
    const files = (await readdir(resolve(root, "db/migrations")))
      .filter((file) => file.endsWith(".sql"))
      .sort();
    database.exec(await readFile(resolve(root, "db/migrations", files[0]), "utf8"));
    database.exec("INSERT INTO messages (text) VALUES ('keep me')");
    for (const file of files.slice(1))
      database.exec(await readFile(resolve(root, "db/migrations", file), "utf8"));
    assert.equal(database.prepare("SELECT text FROM messages").get().text, "keep me");
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((row) => row.name);
    for (const table of ["user", "account", "session", "verification", "rateLimit"])
      assert.ok(tables.includes(table));
  } finally {
    database.close();
  }
});

test("guests stay outside member pages, data, writes and API", async () => {
  const guest = client();
  const landing = await guest("/");
  assert.doesNotMatch(await landing.text(), /existing shared message/);
  for (const headers of [{}, { "x-voidpages": "true", "x-voidpages-version": "2" }]) {
    const response = await guest("/app", undefined, headers);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/");
  }
  assert.equal((await guest("/api/hello")).status, 401);
  assert.equal((await guest("/app?post", { text: "unauthorized message" })).status, 303);
  assert.equal(sql("SELECT count(*) AS count FROM messages")[0].count, 1);
});

test("unrecognized notices do not break the public landing page", async () => {
  assert.equal((await client()("/?notice=__proto__")).status, 200);
});

test("invalid verification links show recovery instructions without a success notice", async () => {
  const guest = client();
  const response = await guest(
    "/api/auth/verify-email?token=invalid&callbackURL=%2F%3Fnotice%3Dverified",
  );
  assert.equal(response.status, 302);
  const page = await guest(response.headers.get("location"));
  const html = await page.text();
  assert.match(html, /verification link is invalid or expired/);
  assert.doesNotMatch(html, /Your email is verified/);
});

test("signup, verification, login, posting, recovery and logout use real sessions", async () => {
  const member = client();
  const existingEmails = (await inbox()).map((message) => message.id);
  assert.equal((await member("/?signup", { email, password })).status, 302);
  const originalVerification = await emailLink("Verify your Mixdrop email", existingEmails);
  assert.equal((await member("/api/auth/get-session")).status, 200);
  assert.equal(await (await member("/api/auth/get-session")).json(), null);
  assert.equal((await member("/?login", { email, password })).status, 400);
  const beforeResend = (await inbox()).map((message) => message.id);
  assert.equal((await member("/?resend", { email })).status, 302);
  const verification = await emailLink("Verify your Mixdrop email", beforeResend);
  assert.equal(originalVerification.pathname, "/api/auth/verify-email");
  assert.equal((await member(verification.href)).status, 302);
  assert.equal((await member("/?signup", { email, password })).status, 302);
  assert.equal(sql("SELECT count(*) AS count FROM user")[0].count, 1);
  assert.equal((await member("/?login", { email, password })).status, 302);
  assert.match(await (await member("/app")).text(), /existing shared message/);
  assert.equal((await member("/api/hello")).status, 200);
  sql("UPDATE user SET emailVerified = 0");
  assert.equal((await member("/api/hello")).status, 403);
  assert.equal((await member("/app?post", { text: "blocked unverified write" })).status, 403);
  sql("UPDATE user SET emailVerified = 1");
  assert.equal((await member("/app?post", { text: "a member message" })).status, 200);
  assert.match(await (await member("/app")).text(), /a member message/);
  assert.match((await member("/app")).headers.get("cache-control"), /no-store/);
  const beforeReset = (await inbox()).map((message) => message.id);
  const recovery = client();
  const knownResponse = await recovery("/?recover", { email });
  const unknownResponse = await client()("/?recover", { email: "unknown@example.test" });
  assert.equal(knownResponse.status, unknownResponse.status);
  assert.equal(knownResponse.headers.get("location"), unknownResponse.headers.get("location"));
  const reset = await emailLink("Reset your Mixdrop password", beforeReset);
  assert.equal(reset.pathname, "/reset-password");
  assert.equal(reset.search, "");
  const token = new URLSearchParams(reset.hash.slice(1)).get("token");
  const newPassword = "a-different-test-password";
  assert.equal(
    (await recovery("/reset-password", { token, password: newPassword, confirmation: newPassword }))
      .status,
    302,
  );
  assert.equal((await member("/api/hello")).status, 401);
  assert.equal((await client()("/?login", { email, password })).status, 400);
  assert.equal(
    (await recovery("/reset-password", { token, password: newPassword, confirmation: newPassword }))
      .status,
    400,
  );
  sql("DELETE FROM rateLimit");
  const returning = client();
  assert.equal((await returning("/?login", { email, password: newPassword })).status, 302);
  assert.equal((await returning("/app?logout", {})).status, 302);
  assert.equal((await returning("/api/hello")).status, 401);
});

test("invalid and expired recovery tokens cannot change a password", async () => {
  const guest = client();
  const body = { password, confirmation: password };
  assert.equal((await guest("/reset-password", { ...body, token: "invalid" })).status, 400);
  const missingToken = await guest("/reset-password", { ...body, token: "" });
  assert.equal(missingToken.status, 200);
  assert.match(await missingToken.text(), /Too small/);
  const previous = (await inbox()).map((message) => message.id);
  assert.equal((await guest("/?recover", { email })).status, 302);
  const link = await emailLink("Reset your Mixdrop password", previous);
  sql("UPDATE verification SET expiresAt = 0");
  assert.equal(
    (
      await guest("/reset-password", {
        ...body,
        token: new URLSearchParams(link.hash.slice(1)).get("token"),
      })
    ).status,
    400,
  );
});

test("password bounds, origin checks and action rate limits reject abuse", async () => {
  const shortPassword = await client()("/?signup", {
    email: "short@example.test",
    password: "too-short",
  });
  assert.equal(shortPassword.status, 200);
  assert.match(await shortPassword.text(), /Too small/);
  const longPassword = await client()("/?signup", {
    email: "long@example.test",
    password: "p".repeat(129),
  });
  assert.equal(longPassword.status, 200);
  assert.match(await longPassword.text(), /Too big/);
  assert.equal(
    (await client()("/?recover", { email }, { origin: "https://evil.example" })).status,
    403,
  );
  const attacker = client();
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal((await attacker("/?resend", { email: "unknown@example.test" })).status, 302);
  }
  assert.equal((await attacker("/?resend", { email: "unknown@example.test" })).status, 429);
});
