import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/auth";
import { dummyPasswordHash, verifyPassword } from "@/lib/password";
import { record, requestMeta } from "@/lib/audit";
import { checkLimit, clearLimit, recordFailure, signInKeys, TooManyAttempts } from "@/lib/rateLimit";
import { createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { normaliseEmail } from "@/lib/users";
import { CHALLENGE_COOKIE, makeChallenge, twoStepOn } from "@/lib/twoStep";

const WRONG = "That email and password don't match an account.";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const email = normaliseEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const ip = clientIp(request.headers);
  const keys = signInKeys(ip, email);
  const meta = requestMeta(request.headers);

  try {
    await checkLimit(keys);
  } catch (err) {
    if (err instanceof TooManyAttempts) {
      await record({ anonymous: true, email }, "auth.rate_limited", { meta });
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
    await record({ anonymous: true, email }, "auth.signin_failed", {
      detail: user ? "wrong password" : "no account with that email",
      meta,
    });
    return NextResponse.json({ error: WRONG }, { status: 401 });
  }
  if (user.blocked) {
    await record({ user }, "auth.signin_blocked", { meta });
    return NextResponse.json(
      { error: "This account is blocked. Ask your FlipTally admin." },
      { status: 403 }
    );
  }

  await clearLimit(keys);

  // Two-step sign-in: the password was right, now ask for the authenticator code.
  // No session yet, just a 5-minute signed cookie naming the user.
  if (twoStepOn(user)) {
    const challenge = await makeChallenge(user.id);
    const res = NextResponse.json({ ok: true, twoStep: true });
    res.cookies.set(CHALLENGE_COOKIE, challenge.value, sessionCookieOptions(challenge.expires));
    return res;
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastSignInAt: new Date() } });
  const { cookieValue, expiresAt } = await createSession(user.id, {
    userAgent: request.headers.get("user-agent"),
    ip,
  });

  await record({ user }, "auth.signin", { meta });

  const res = NextResponse.json({ ok: true, mustChangePassword: user.mustChangePassword });
  res.cookies.set(SESSION_COOKIE, cookieValue, sessionCookieOptions(expiresAt));
  return res;
}
