import { defineHandler } from "void";
import { requireVerifiedUser } from "../../src/require-verified-user";

export const GET = defineHandler((c) => {
  requireVerifiedUser(c);
  return {
    message: "Hello from Void",
    framework: "React",
    database: "D1",
  };
});
