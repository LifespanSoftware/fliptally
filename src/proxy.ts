import { NextRequest, NextResponse } from "next/server";

// Quick first check only: is there a session cookie at all? The real check
// (signature, session still in the database, user not blocked) happens in every
// page and API route through src/lib/auth.ts, as Next.js recommends.
const SESSION_COOKIE = "fliptally_session";

const PUBLIC_PATHS = new Set([
  // The public home page and the information pages it links to.
  "/welcome",
  "/help",
  "/changelog",
  "/terms",
  "/login",
  "/setup",
  "/api/login",
  "/login/verify",
  "/api/login/verify",
  "/api/setup",
  "/api/health",
  "/api/errors",
  // Service worker, manifest and app icons must stay reachable without a
  // session cookie so an installed/offline PWA shell can always load.
  "/sw.js",
  "/manifest.webmanifest",
  "/offline",
  "/icon-192",
  "/icon-512",
  "/icon",
  "/apple-icon",
]);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Let pages know which path was asked for, so a redirect to /login can come back to it.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-fliptally-path", pathname + search);
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });

  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/_next") || pathname.startsWith("/screenshots/")) {
    return next();
  }

  if (request.cookies.has(SESSION_COOKIE)) return next();

  // Signed-out visitors to the home page get the page about FlipTally, not a sign-in form.
  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/welcome";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
