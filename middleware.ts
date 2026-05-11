import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const intlMiddleware = createMiddleware(routing);

const protectedPaths = ["/plans"];
const authPaths = ["/login", "/register", "/forgot-password"];

function withNoStoreHeaders(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Extract locale from pathname
  const pathnameHasLocale = routing.locales.some(
    (locale) => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`
  );

  // Get the path without locale prefix
  const pathWithoutLocale = pathnameHasLocale
    ? pathname.replace(/^\/[^/]+/, "") || "/"
    : pathname;

  const sessionCookie = request.cookies.get("planflow_session");

  // Check if the path is protected
  const isProtected = protectedPaths.some((path) => pathWithoutLocale.startsWith(path));
  const isAuthPath = authPaths.some((path) => pathWithoutLocale.startsWith(path));

  // Get locale for redirects
  const locale = pathnameHasLocale ? pathname.split("/")[1] : routing.defaultLocale;

  // Redirect unauthenticated users away from protected routes
  if (isProtected && !sessionCookie) {
    const loginUrl = new URL(`/${locale}/login`, request.url);
    loginUrl.searchParams.set("redirect", pathWithoutLocale);
    return withNoStoreHeaders(NextResponse.redirect(loginUrl));
  }

  // Redirect authenticated users away from auth pages
  if (isAuthPath && sessionCookie) {
    return withNoStoreHeaders(NextResponse.redirect(new URL(`/${locale}`, request.url)));
  }

  // Handle i18n routing
  return withNoStoreHeaders(intlMiddleware(request));
}

export const config = {
  matcher: ["/", "/(zh|en)", "/(zh|en)/:path*", "/((?!_next|_vercel|.*\\..*).*)"],
};
