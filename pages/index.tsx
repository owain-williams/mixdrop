import { useState } from "react";
import type { FormEvent } from "react";
import { auth } from "void/client";
import type { Props } from "./index.server";
import { passwordLimits } from "../src/password-limits";
import "./style.css";

const modes = {
  login: { title: "Log in", button: "Log in" },
  signup: { title: "Create an account", button: "Sign up" },
  verify: { title: "Resend verification", button: "Send verification email" },
  forgot: { title: "Forgot your password?", button: "Send password reset email" },
};

type Mode = keyof typeof modes;
const modeOrder: Array<Mode> = ["login", "signup", "verify", "forgot"];
type Notice = { type: "error" | "status"; text: string };
const verificationReturn = "/?notice=verification";
const verificationSent = "If this address needs verification, check your email for a link.";
const resetSent = "If an account exists for this address, check your email for a reset link.";
const requestFailed = "That request could not be completed. Try again in a moment.";

export default function LandingPage({ initialNotice }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(initialNotice);
  const { title, button } = modes[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const form = event.currentTarget;
    const address = email.trim().toLowerCase();
    const password = String(new FormData(form).get("password") ?? "");
    setPending(true);
    setNotice(null);
    try {
      if (mode === "login") {
        const { error } = await auth.signIn.email({ email: address, password });
        if (!error) {
          window.location.assign("/app");
          return;
        }
        const text = error.code === "EMAIL_NOT_VERIFIED"
          ? "Verify your email before logging in. You can request another verification email below."
          : error.code === "INVALID_EMAIL_OR_PASSWORD"
            ? "The email or password is incorrect."
            : requestFailed;
        setNotice({ type: "error", text });
      } else if (mode === "signup") {
        const { error } = await auth.signUp.email({
          email: address,
          password,
          name: address.split("@")[0],
          callbackURL: verificationReturn,
        });
        setNotice(error ? { type: "error", text: requestFailed } : { type: "status", text: verificationSent });
      } else if (mode === "verify") {
        const { error } = await auth.sendVerificationEmail({ email: address, callbackURL: verificationReturn });
        setNotice(error ? { type: "error", text: requestFailed } : { type: "status", text: verificationSent });
      } else {
        const { error } = await auth.requestPasswordReset({ email: address, redirectTo: "/reset-password" });
        setNotice(error ? { type: "error", text: requestFailed } : { type: "status", text: resetSent });
      }
    } catch {
      setNotice({ type: "error", text: requestFailed });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="account-page">
      <header>
        <h1>Mixdrop</h1>
        <p>Sign in with a verified email to access Mixdrop.</p>
      </header>
      <section className="account-card" aria-labelledby="account-title">
        <h2 id="account-title">{title}</h2>
        <form key={mode} method="post" onSubmit={(event) => void submit(event)} className="account-form">
          <label htmlFor="account-email">Email</label>
          <input id="account-email" name="email" type="email" autoComplete="email" required
            value={email} onChange={(event) => setEmail(event.target.value)} />
          {(mode === "login" || mode === "signup") && <>
            <label htmlFor="account-password">Password</label>
            <input id="account-password" name="password" type="password" required
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? passwordLimits.min : undefined}
              maxLength={passwordLimits.max}
              aria-describedby={mode === "signup" ? "password-hint" : undefined} />
            {mode === "signup" && <p id="password-hint">Use at least {passwordLimits.min} characters.</p>}
          </>}
          <button type="submit" disabled={pending}>{button}</button>
        </form>
        {notice && <p role={notice.type === "error" ? "alert" : "status"}>{notice.text}</p>}
        <div className="account-options">
          {modeOrder.map((item) => item === mode ? null : (
            <button key={item} type="button" disabled={pending} onClick={() => {
              setMode(item);
              setNotice(null);
            }}>{modes[item].title}</button>
          ))}
        </div>
      </section>
    </main>
  );
}
