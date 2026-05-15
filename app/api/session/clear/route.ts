import { SESSION_COOKIE } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";

function getPublicOrigin(request: NextRequest) {
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  const forwardedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const forwardedPort = request.headers.get("x-forwarded-port");

  const host = forwardedPort
    && !forwardedHost.includes(":")
    && !((forwardedProto === "https" && forwardedPort === "443") || (forwardedProto === "http" && forwardedPort === "80"))
      ? `${forwardedHost}:${forwardedPort}`
      : forwardedHost;

  return `${forwardedProto}://${host}`;
}

export async function GET(request: NextRequest) {
  const redirectTo = request.nextUrl.searchParams.get("redirect");
  const safeRedirectPath = redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
    ? redirectTo
    : "/";

  const response = NextResponse.redirect(new URL(safeRedirectPath, getPublicOrigin(request)));
  response.cookies.delete(SESSION_COOKIE);
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}
