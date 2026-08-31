import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { getServerEnv } from "@/lib/env";
import { DEMO_COOKIE, isDemoCookie } from "./intent";

export function isDemoRequest(request: NextRequest): boolean {
  if (isDemoCookie(request.cookies.get(DEMO_COOKIE)?.value)) return true;
  return !getServerEnv().DATABASE_URL;
}

export function demoCookieHeader(enabled: boolean) {
  const maxAge = enabled ? 60 * 60 * 24 * 7 : 0;
  const value = enabled ? "1" : "";
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${DEMO_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function withDemoCookie(response: NextResponse, enabled: boolean) {
  response.headers.set("Set-Cookie", demoCookieHeader(enabled));
  return response;
}
