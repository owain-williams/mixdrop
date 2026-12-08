import { defineHandler, type InferProps } from "void";
import { db, desc } from "void/db";
import { createInsertSchema } from "void/drizzle-zod";
import { messages } from "@schema";
import { authRequest } from "../src/auth-request";
import { requireVerifiedUser } from "../src/require-verified-user";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  const user = requireVerifiedUser(c, "/");
  const rows = await db.select().from(messages).orderBy(desc(messages.id));
  return { email: user.email, messages: rows };
});

export const actions = {
  post: defineHandler.withValidator({
    body: createInsertSchema(messages, { text: (schema) => schema.trim().min(1).max(1000) }).pick({
      text: true,
    }),
  })(async (c, { body }) => {
    requireVerifiedUser(c, "/");
    await db.insert(messages).values(body);
  }),
  logout: defineHandler(async (c) => {
    await authRequest(c, "sign-out", {}, "Unable to log out. Please try again.");
    return c.redirect("/");
  }),
};
