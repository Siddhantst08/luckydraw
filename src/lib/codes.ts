import "server-only";
import { randomInt } from "node:crypto";

// No 0/O/1/I/L to avoid mix-ups when sharing codes by message.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function generateLoginCode(len = 8) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}
export const normalizeCode = (c: string) => c.trim().toUpperCase().replace(/\s+/g, "");
