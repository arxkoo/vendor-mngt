// Shared-passcode auth with two roles:
//   full      — APP_PASSCODE: every tab
//   purchases — PURCHASES_PASSCODE: only the Purchases tab (view and edit)
// The cookie holds "<role>.<HMAC>", keyed by AUTH_SECRET (or the passcodes), and includes
// that role's passcode, so changing a passcode signs out everyone who used it.

export const COOKIE_NAME = "office_session";
export const ROLE_HEADER = "x-office-role";

export type Role = "full" | "purchases";

function passcodeFor(role: Role): string {
  return (role === "full" ? process.env.APP_PASSCODE : process.env.PURCHASES_PASSCODE) || "";
}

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

export async function sessionToken(role: Role): Promise<string> {
  return `${role}.${await hmac(`office-tracker:${role}:${passcodeFor(role)}`, secret())}`;
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The role a session cookie grants, or null if it isn't valid. */
export async function sessionRole(value: string | undefined): Promise<Role | null> {
  if (!authConfigured()) return "full"; // no passcode set → open (local dev)
  if (!value) return null;
  const role = value.split(".")[0];
  if (role !== "full" && role !== "purchases") return null;
  if (!passcodeFor(role)) return null; // that passcode was removed
  return safeEqual(value, await sessionToken(role)) ? role : null;
}

/** Which role a typed passcode unlocks, if any. */
export function roleForPasscode(input: string): Role | null {
  if (!input) return null;
  const full = process.env.APP_PASSCODE || "";
  const purchases = process.env.PURCHASES_PASSCODE || "";
  if (full && safeEqual(input, full)) return "full";
  if (purchases && safeEqual(input, purchases)) return "purchases";
  return null;
}

/** API paths the purchases-only role may call. */
export function purchasesMayAccess(pathname: string, method: string): boolean {
  if (pathname === "/" || pathname === "/api/logout") return true;
  if (pathname === "/api/data/purchases" || pathname.startsWith("/api/data/purchases/")) return true;
  if (pathname === "/api/upload" || pathname === "/api/file") return true; // limited to purchase files in the routes
  if (pathname === "/api/settings") return method === "GET";
  return false;
}
