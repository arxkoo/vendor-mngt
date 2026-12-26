import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_NAME, ROLE_HEADER, purchasesMayAccess, sessionRole } from "./lib/auth";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Never trust a role header sent by the browser.
  const headers = new Headers(req.headers);
  headers.delete(ROLE_HEADER);

  if (pathname === "/login" || pathname === "/api/login") {
    return NextResponse.next({ request: { headers } });
  }

  const role = await sessionRole(req.cookies.get(COOKIE_NAME)?.value);

  if (!role) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (role === "purchases" && !purchasesMayAccess(pathname, req.method)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "This passcode only opens Purchases." }, { status: 403 });
    const url = req.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  headers.set(ROLE_HEADER, role);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
