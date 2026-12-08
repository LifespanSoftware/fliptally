import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/auth";
import { dummyPasswordHash, verifyPassword } from "@/lib/password";
import { checkLimit, clearLimit, pruneExpired, recordFailure, signInKeys, TooManyAttempts } from "@/lib/rateLimit";
import { createSession, pruneExpiredSessions, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { normaliseEmail } from "@/lib/users";

const WRONG = "That email and password don't match an account.";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const ip = clientIp(request.headers);
  const keys = signInKeys(ip, email);

  try {
    await checkLimit(keys);
  } catch (err) {
    if (err instanceof TooManyAttempts) {
      return NextResponse.json(
        { error: err.message },
        { status: 429, headers: { "Retry-After": String(err.retryAfterSeconds) } }
      );
    }
    throw err;
  }

  const user = email ? await prisma.user.findUnique({ where: { email } }) : null;
  // Always run one password check so a missing account takes as long as a wrong password.
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyPasswordHash()));

  if (!user || !ok) {
    await recordFailure(keys);
    console.warn(`[auth] failed sign-in for ${email || "(no email)"} from ${ip}`);
    return NextResponse.json({ error: WRONG }, { status: 401 });
  }
  if (user.blocked) {
    return NextResponse.json(
      { error: "This account is blocked. Ask your FlipTally admin." },
      { status: 403 }
    );
  }

  await clearLimit(keys);
  // Tidy up old rows now and then (until there are scheduled jobs for it).
  await Promise.all([pruneExpired(), pruneExpiredSessions()]).catch(() => null);
  await prisma.user.update({ where: { id: user.id }, data: { lastSignInAt: new Date() } });
  const { cookieValue, expiresAt } = await createSession(user.id, {
    userAgent: request.headers.get("user-agent"),
    ip,
  });

  const res = NextResponse.json({ ok: true, mustChangePassword: user.mustChangePassword });
  res.cookies.set(SESSION_COOKIE, cookieValue, sessionCookieOptions(expiresAt));
  return res;
}
