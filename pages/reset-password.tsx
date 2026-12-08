import { useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { auth } from "void/client";
import { passwordLimits } from "../src/password-limits";
import "./style.css";

const invalidLink = "This reset link is invalid or expired. Request another from the landing page.";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
}

export default function ResetPasswordPage() {
  const token = useSyncExternalStore(subscribeToHash, getToken, () => null);
  const [pending, setPending] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !token) {
      return;
    }

    const newPassword = String(new FormData(event.currentTarget).get("password") ?? "");
    setPending(true);
    setError("");
    try {
      const { error: resetError } = await auth.resetPassword({ token, newPassword });
      if (resetError) {
        setError(resetError.code === "INVALID_TOKEN"
          ? invalidLink
          : "Could not reset your password. Try again in a moment.");
        return;
      }
      window.history.replaceState(null, "", "/reset-password");
      setComplete(true);
    } catch {
      setError("Could not reset your password. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="account-page">
      <h1>Reset your password</h1>
      <section className="account-card" aria-label="Password reset">
        {complete ? <p role="status">Password updated. Log in with your new password.</p>
          : token === null ? <p role="status">Loading the reset form…</p>
          : token ? (
            <form method="post" onSubmit={(event) => void submit(event)} className="account-form">
              <label htmlFor="new-password">New password</label>
              <input id="new-password" name="password" type="password" autoComplete="new-password"
                required minLength={passwordLimits.min} maxLength={passwordLimits.max} aria-describedby="reset-hint" />
              <p id="reset-hint">Use at least {passwordLimits.min} characters.</p>
              <button type="submit" disabled={pending}>Reset password</button>
            </form>
          ) : <p>{invalidLink}</p>}
        {error && <p role="alert">{error}</p>}
        <a href="/">Back to Mixdrop</a>
      </section>
    </main>
  );
}
