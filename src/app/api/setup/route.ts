import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { hashPassword, passwordProblem } from "@/lib/password";
import { checkLimit, recordFailure, TooManyAttempts } from "@/lib/rateLimit";
import { createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { claimOrphanSales, emailProblem, normaliseEmail } from "@/lib/users";

// First-run setup: creates the first admin while there are no accounts at all.
// If the old shared passcode (FLIPTALLY_PASSCODE) is still set, it must be entered
// here, so an existing deployment can't be claimed by whoever finds it first.

function sameText(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().slice(0, 100);
  const email = normaliseEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const ip = clientIp(request.headers);
  const keys = [`setup:ip:${ip}`];

  const passcode = process.env.FLIPTALLY_PASSCODE;
  if (passcode) {
    try {
      await checkLimit(keys);
    } catch (err) {
      if (err instanceof TooManyAttempts) return NextResponse.json({ error: err.message }, { status: 429 });
      throw err;
    }
    if (!sameText(String(body.passcode ?? ""), passcode)) {
      await recordFailure(keys);
      await record({ anonymous: true, email }, "auth.signin_failed", {
        detail: "wrong passcode on the setup screen",
        meta: requestMeta(request.headers),
      });
      return NextResponse.json({ error: "That passcode isn't right." }, { status: 401 });
    }
  }

  if (!name) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  const problem = emailProblem(email) ?? passwordProblem(password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const passwordHash = await hashPassword(password);
  const user = await prisma.$transaction(async (tx) => {
    if ((await tx.user.count()) > 0) return null;
    const created = await tx.user.create({
      data: { name, email, passwordHash, role: "ADMIN", lastSignInAt: new Date() },
    });
    const claimed = await claimOrphanSales(tx, created.id);
    return { ...created, claimed: claimed.count };
  });
  if (!user) {
    return NextResponse.json({ error: "FlipTally is already set up. Sign in instead." }, { status: 409 });
  }

  await record({ user }, "auth.setup", {
    target: { type: "user", id: user.id, label: user.email },
    detail: user.claimed ? `${user.claimed} existing sale(s) given to this account` : null,
    meta: requestMeta(request.headers),
  });

  const { cookieValue, expiresAt } = await createSession(user.id, {
    userAgent: request.headers.get("user-agent"),
    ip,
  });
  const res = NextResponse.json({ ok: true }, { status: 201 });
  res.cookies.set(SESSION_COOKIE, cookieValue, sessionCookieOptions(expiresAt));
  return res;
}
