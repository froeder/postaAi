import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";
import { integrationAllowed } from "./lib/integration";

const PUBLIC = ["/login", "/api/auth/login", "/api/media/public/", "/api/health", "/_next", "/favicon", "/manifest.webmanifest", "/sw.js", "/app-icon-", "/tiktokba54QQYe2GwxHeEn0dslrlbOYRnLG6oS.txt"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();

  const token = req.cookies.get("rs_session")?.value;
  let ok = false;
  if (token && process.env.SESSION_SECRET) {
    try {
      await jwtVerify(token, new TextEncoder().encode(process.env.SESSION_SECRET));
      ok = true;
    } catch {}
  }
  if (ok) return NextResponse.next();
  if (await integrationAllowed(req.method, pathname, req.headers.get("authorization"))) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };