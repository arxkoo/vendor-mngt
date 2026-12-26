import { NextResponse } from "next/server";
import { COOKIE_NAME, authConfigured, roleForPasscode, sessionToken } from "@/lib/auth";

export async function POST(req: Request) {
  if (!authConfigured()) {
    return NextResponse.json({ error: "APP_PASSCODE is not set on the server." }, { status: 500 });
  }
  const body = (await req.json().catch(() => ({}))) as { passcode?: string };
  const role = roleForPasscode(String(body.passcode ?? ""));
  if (!role) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(COOKIE_NAME, await sessionToken(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 90, // 90 days
  });
  return res;
}
