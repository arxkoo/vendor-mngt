// Shared-passcode auth. The cookie holds an HMAC of a fixed message keyed by
// AUTH_SECRET (or the passcode itself), so changing the passcode logs everyone out.

export const COOKIE_NAME = "office_session";

function secret(): string {
  return process.env.AUTH_SECRET || process.env.APP_PASSCODE || "";
}

export function authConfigured(): boolean {
  return !!process.env.APP_PASSCODE;
}

async function hmac(message: string, key: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function sessionToken(): Promise<string> {
  // Includes the passcode so a passcode change invalidates old sessions even when AUTH_SECRET is fixed.
  return hmac(`office-tracker:${process.env.APP_PASSCODE || ""}`, secret());
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isValidSession(value: string | undefined): Promise<boolean> {
  if (!authConfigured()) return true; // no passcode set → open (local dev)
  if (!value) return false;
  return safeEqual(value, await sessionToken());
}

export function checkPasscode(input: string): boolean {
  const expected = process.env.APP_PASSCODE || "";
  return !!expected && safeEqual(input, expected);
}
