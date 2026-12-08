import { useEffect, useState } from "react";
import { Form, useForm } from "@void/react";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../src/auth-policy";
import "./style.css";

export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const form = useForm(
    "/reset-password",
    { token: "", password: "", confirmation: "" },
    { throwOnError: false },
  );
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    form.setData("token", token);
    window.history.replaceState(window.history.state, "", "/reset-password");
    setReady(true);
  }, []);
  return (
    <main className="recovery-shell">
      <a className="wordmark" href="/">
        mixdrop<span aria-hidden="true">.</span>
      </a>
      <section className="account-card" aria-labelledby="reset-title">
        <p className="eyebrow">A FRESH START</p>
        <h1 id="reset-title">Choose a new password.</h1>
        {ready && !form.data.token ? (
          <p className="error" role="alert">
            This reset link is missing or invalid. <a href="/">Request a new link.</a>
          </p>
        ) : (
          <Form form={form} className="account-form">
            <p className="card-description">
              Use {MIN_PASSWORD_LENGTH}–{MAX_PASSWORD_LENGTH} characters. You’ll log in again after
              resetting.
            </p>
            <label htmlFor="new-password">New password</label>
            <input
              id="new-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              value={form.data.password}
              onChange={(event) => form.setData("password", event.target.value)}
            />
            <label htmlFor="confirm-password">Confirm password</label>
            <input
              id="confirm-password"
              name="confirmation"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              value={form.data.confirmation}
              onChange={(event) => form.setData("confirmation", event.target.value)}
            />
            <button className="primary" type="submit" disabled={!ready || form.pending}>
              {form.pending ? "Changing password…" : "Change password"}
            </button>
          </Form>
        )}
        <p className="account-links">
          <a href="/">Back to login or request another link</a>
        </p>
      </section>
    </main>
  );
}
