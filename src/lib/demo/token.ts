import { createHash, randomBytes } from "node:crypto";

/**
 * Demo bearer tokens. 32 bytes from the OS CSPRNG = 256 bits of entropy, so
 * a plain SHA-256 is the right storage hash: there is nothing to brute-force
 * (a password hash like bcrypt only helps for low-entropy secrets). The raw
 * token exists only in the visitor's HttpOnly cookie — never in the
 * database, logs, URLs or client-readable storage.
 */
export const DEMO_TOKEN_BYTES = 32;

export function generateDemoToken(): string {
  return randomBytes(DEMO_TOKEN_BYTES).toString("base64url");
}

export function hashDemoToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
