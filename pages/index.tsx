import { useState } from "react";
import { Form, useForm } from "@void/react";
import type { Props } from "./index.server";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../src/auth-policy";
import "./style.css";

type Mode = "login" | "signup" | "recover" | "resend";

export default function HomePage({ notice, verificationError }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const login = useForm("/?login", { email: "", password: "" }, { throwOnError: false });
  const signup = useForm("/?signup", { email: "", password: "" }, { throwOnError: false });
  const recover = useForm("/?recover", { email: "" }, { throwOnError: false });
  const resend = useForm("/?resend", { email: "" }, { throwOnError: false });

  return (
    <main className="landing">
      <section className="intro">
        <a className="wordmark" href="/">
          mixdrop<span aria-hidden="true">.</span>
        </a>
        <p className="eyebrow">A space for your next idea</p>
        <h1>
          Good things start <br />
          with a message.
        </h1>
        <p className="lead">Verify your email, pull up a seat, and share what’s on your mind.</p>
        <div className="intro-note">
          <span aria-hidden="true">↗</span> Your next conversation is one sign-in away.
        </div>
      </section>
      <section className="account-card" aria-labelledby="account-title">
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {verificationError && (
          <p className="error" role="alert">
            This verification link is invalid or expired. Request a new one below.
          </p>
        )}
        {(mode === "login" || mode === "signup") && (
          <div className="tabs" aria-label="Account options">
            <button type="button" aria-pressed={mode === "login"} onClick={() => setMode("login")}>
              Log in
            </button>
            <button
              type="button"
              aria-pressed={mode === "signup"}
              onClick={() => setMode("signup")}
            >
              Sign up
            </button>
          </div>
        )}
        <p className="eyebrow">WELCOME TO MIXDROP</p>
        <h2 id="account-title">
          {mode === "login"
            ? "Welcome back."
            : mode === "signup"
              ? "Make yourself at home."
              : mode === "recover"
                ? "Let’s get you back in."
                : "Check your inbox."}
        </h2>
        <p className="card-description">
          {mode === "login"
            ? "Log in to pick up where you left off."
            : mode === "signup"
              ? "Create an account. Verify your email. Join in."
              : mode === "recover"
                ? "We’ll send a link to reset your password."
                : "Request a fresh email verification link."}
        </p>
        {mode === "login" && (
          <Form form={login} className="account-form">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={login.data.email}
              onChange={(event) => login.setData("email", event.target.value)}
            />
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={MAX_PASSWORD_LENGTH}
              value={login.data.password}
              onChange={(event) => login.setData("password", event.target.value)}
            />
            <button className="primary" type="submit" disabled={login.pending}>
              {login.pending ? "Logging in…" : "Log in"}
            </button>
          </Form>
        )}
        {mode === "signup" && (
          <Form form={signup} className="account-form">
            <label htmlFor="signup-email">Email address</label>
            <input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={signup.data.email}
              onChange={(event) => signup.setData("email", event.target.value)}
            />
            <label htmlFor="signup-password">Password</label>
            <input
              id="signup-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              aria-describedby="password-help"
              value={signup.data.password}
              onChange={(event) => signup.setData("password", event.target.value)}
            />
            <small id="password-help">
              Use {MIN_PASSWORD_LENGTH}–{MAX_PASSWORD_LENGTH} characters.
            </small>
            <button className="primary" type="submit" disabled={signup.pending}>
              {signup.pending ? "Creating account…" : "Create account"}
            </button>
          </Form>
        )}
        {mode === "recover" && (
          <Form form={recover} className="account-form">
            <label htmlFor="recover-email">Email address</label>
            <input
              id="recover-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={recover.data.email}
              onChange={(event) => recover.setData("email", event.target.value)}
            />
            <button className="primary" type="submit" disabled={recover.pending}>
              {recover.pending ? "Requesting link…" : "Send reset link"}
            </button>
          </Form>
        )}
        {mode === "resend" && (
          <Form form={resend} className="account-form">
            <label htmlFor="resend-email">Email address</label>
            <input
              id="resend-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={resend.data.email}
              onChange={(event) => resend.setData("email", event.target.value)}
            />
            <button className="primary" type="submit" disabled={resend.pending}>
              {resend.pending ? "Requesting link…" : "Resend verification email"}
            </button>
          </Form>
        )}
        <nav className="account-links" aria-label="Account recovery">
          {mode !== "login" && (
            <button type="button" onClick={() => setMode("login")}>
              Back to login
            </button>
          )}
          {mode === "login" && (
            <button type="button" onClick={() => setMode("recover")}>
              Forgot password?
            </button>
          )}
          {mode !== "resend" && (
            <button type="button" onClick={() => setMode("resend")}>
              Resend verification email
            </button>
          )}
        </nav>
        <p className="secure-note">A verified email keeps your account yours.</p>
      </section>
      <footer className="landing-footer">A little less noise. A little more connection.</footer>
    </main>
  );
}
