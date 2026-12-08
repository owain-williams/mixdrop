import { Form, useForm } from "@void/react";
import type { Props } from "./app.server";
import "./style.css";

export default function MemberPage({ email, messages }: Props) {
  const post = useForm("/app?post", { text: "" }, { resetOnSuccess: true, throwOnError: false });
  const logout = useForm("/app?logout", {}, { throwOnError: false });
  return (
    <main className="member-shell">
      <header className="member-header">
        <a className="wordmark" href="/">
          mixdrop<span aria-hidden="true">.</span>
        </a>
        <div className="member-account">
          <span>{email}</span>
          <Form form={logout}>
            <button className="secondary" type="submit" disabled={logout.pending}>
              Log out
            </button>
          </Form>
        </div>
      </header>
      <section className="conversation" aria-labelledby="messages-title">
        <p className="eyebrow">THE CONVERSATION</p>
        <h1 id="messages-title">Make room for ideas.</h1>
        <p className="lead">A shared space for verified Mixdrop members.</p>
        <Form form={post} className="message-form">
          <label htmlFor="message-text">What’s on your mind?</label>
          <textarea
            id="message-text"
            name="text"
            required
            maxLength={1000}
            rows={3}
            value={post.data.text}
            onChange={(event) => post.setData("text", event.target.value)}
          />
          <button className="primary" type="submit" disabled={post.pending}>
            {post.pending ? "Posting…" : "Post message"}
          </button>
        </Form>
        {messages.length === 0 ? (
          <p className="empty-state">No messages yet. Start the conversation.</p>
        ) : (
          <ul className="messages">
            {messages.map((message) => (
              <li key={message.id}>
                <p>{message.text}</p>
                <small>{String(message.createdAt)}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
