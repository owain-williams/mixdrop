import { useState } from "react";
import { Form, useForm } from "@void/react";
import { auth } from "void/client";
import type { Props } from "./app.server";
import "./style.css";

export default function AppPage({ email, messages }: Props) {
  const form = useForm("/app", { text: "" });
  const [pending, setPending] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  async function signOut() {
    setPending(true);
    setSignOutError(false);
    try {
      const { error } = await auth.signOut();
      if (!error) {
        window.location.replace("/");
        return;
      }
    } catch {
      // Keep the page open if sign-out did not complete.
    }
    setPending(false);
    setSignOutError(true);
  }

  return (
    <main className="account-page">
      <header className="account-card member-header">
        <div>
          <h1>Mixdrop</h1>
          <p>Signed in as {email}</p>
        </div>
        <button type="button" disabled={pending} onClick={() => void signOut()}>Log out</button>
        {signOutError && <p role="alert">Could not log out. Try again.</p>}
      </header>
      <section className="account-card" aria-labelledby="messages-title">
        <h2 id="messages-title">Messages</h2>
        {messages.length === 0 ? <p>No messages yet.</p> : (
          <ul className="messages">
            {messages.map((message) => (
              <li key={message.id}>
                <strong>{message.text}</strong>
                <small>{String(message.createdAt)}</small>
              </li>
            ))}
          </ul>
        )}
        <Form form={form} className="message-form">
          <label htmlFor="message-text">Message</label>
          <div className="message-fields">
            <input id="message-text" name="text" value={form.data.text}
              onChange={(event) => form.setData("text", event.target.value)} required maxLength={1000} />
            <button type="submit" disabled={form.pending}>Add message</button>
          </div>
        </Form>
      </section>
    </main>
  );
}
