import { defineHandler } from "void";
import type { InferProps } from "void";
import { db, desc } from "void/db";
import { messages } from "@schema";
import { createInsertSchema } from "void/drizzle-zod";
import { requireVerifiedUser } from "../src/require-verified-user";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  const user = requireVerifiedUser(c, { throwRedirect: "/" });
  const rows = await db.select().from(messages).orderBy(desc(messages.id));
  return { email: user.email, messages: rows };
});
export const action = defineHandler.withValidator({
  body: createInsertSchema(messages, { text: schema => schema.trim().min(1).max(1000) }).pick({ text: true }),
})(async (c, { body }) => {
  requireVerifiedUser(c, { throwRedirect: "/" });
  await db.insert(messages).values(body);
});
