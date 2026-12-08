import { sendEmail } from "void/email";

export async function sendAccountLink(to: string, subject: string, text: string) {
  const { waitUntil } = await import("cloudflare:workers");
  waitUntil(
    sendEmail({ to, subject, text })
      .then((result) => {
        if (!result.ok) console.error("Account email delivery failed");
      })
      .catch(() => console.error("Account email delivery failed")),
  );
}
