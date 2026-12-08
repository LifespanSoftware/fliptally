import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { NextResponse } from "next/server";
import type { Session, User } from "@prisma/client";
import { prisma } from "./prisma";
import { SESSION_COOKIE, sessionIdFromCookie } from "./session";

// Authoritative sign-in checks. src/proxy.ts only looks for the cookie so it can
// redirect quickly; every page and API route that touches data calls one of the
// require* helpers below, which check the signature, the session in the database,
// expiry and whether the user is blocked.

export type Current = { user: User; session: Session };

const LAST_SEEN_EVERY_MS = 10 * 60 * 1000;

export const getCurrent = cache(async (): Promise<Current | null> => {
  const store = await cookies();
  const sessionId = await sessionIdFromCookie(store.get(SESSION_COOKIE)?.value);
  if (!sessionId) return null;

  const session = await prisma.session.findUnique({ where: { id: sessionId }, include: { user: true } });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now() || session.user.blocked) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => null);
    return null;
  }

  if (Date.now() - session.lastSeenAt.getTime() > LAST_SEEN_EVERY_MS) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => null);
  }

  const { user, ...rest } = session;
  return { user, session: rest };
});

/** For pages: the signed-in user, or a redirect to sign in / choose a password. */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<Current> {
  const current = await getCurrent();
  if (!current) {
    const path = (await headers()).get("x-fliptally-path") ?? "/";
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }
  if (current.user.mustChangePassword && !opts.allowPasswordChange) {
    redirect("/account/password");
  }
  return current;
}

/** For admin pages: a signed-in admin, otherwise a 404 so the page isn't advertised. */
export async function requireAdmin(): Promise<Current> {
  const current = await requireUser();
  if (current.user.role !== "ADMIN") notFound();
  return current;
}

/**
 * For API routes. Returns the signed-in user, or a JSON error response to return as-is:
 *   const auth = await apiUser(); if (auth instanceof NextResponse) return auth;
 */
export async function apiUser(
  opts: { admin?: boolean; allowPasswordChange?: boolean } = {}
): Promise<Current | NextResponse> {
  const current = await getCurrent();
  if (!current) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (current.user.mustChangePassword && !opts.allowPasswordChange) {
    return NextResponse.json({ error: "Choose a new password first." }, { status: 403 });
  }
  if (opts.admin && current.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Only admins can do that." }, { status: 403 });
  }
  return current;
}

/** Client IP for rate limiting: the first X-Forwarded-For hop (set by Dokploy/Traefik), else X-Real-IP. */
export function clientIp(h: Headers): string {
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || "unknown";
}
