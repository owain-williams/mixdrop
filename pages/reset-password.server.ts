import { defineHandler } from "void";

export const loader = defineHandler((c) => {
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  return {};
});
