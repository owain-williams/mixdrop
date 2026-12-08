import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

test("account responses do not await email delivery or log private provider errors", async (context) => {
  const pending = Promise.withResolvers();
  let background;
  const state = {
    send: () => pending.promise,
    wait: (promise) => {
      background = promise;
    },
  };
  const key = "__mixdropEmailTest";
  globalThis[key] = state;
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "void/email" || specifier === "cloudflare:workers") {
        return { url: `test:${specifier}`, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url === "test:void/email") {
        return {
          format: "module",
          source: `export const sendEmail = globalThis.${key}.send;`,
          shortCircuit: true,
        };
      }
      if (url === "test:cloudflare:workers") {
        return {
          format: "module",
          source: `export const waitUntil = globalThis.${key}.wait;`,
          shortCircuit: true,
        };
      }
      return nextLoad(url, context);
    },
  });
  try {
    const errors = context.mock.method(console, "error", () => {});
    const { sendAccountLink } = await import("../src/account-email.ts");
    await sendAccountLink("member@example.test", "Account link", "private token");
    assert.ok(background);
    assert.equal(errors.mock.callCount(), 0);
    pending.resolve({ ok: false, error: { message: "private@example.test secret token" } });
    await background;
    assert.deepEqual(
      errors.mock.calls.map((call) => call.arguments),
      [["Account email delivery failed"]],
    );
  } finally {
    hooks.deregister();
    delete globalThis[key];
  }
});
