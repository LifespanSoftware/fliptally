import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clientIp } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { checkLimit, clearLimit, recordFailure, TooManyAttempts } from "@/lib/rateLimit";
import { createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { decryptSecret, SecretBoxError } from "@/lib/secretBox";
import { logError } from "@/lib/errors";
import {
  CHALLENGE_COOKIE,
  looksLikeRecoveryCode,
  matchTotp,
  readChallenge,
  recoveryCodesLeft,
  redeemRecoveryCode,
} from "@/lib/twoStep";

// Second step of sign-in: the password was right (shown by the signed challenge
// cookie), now check the authenticator code or a recovery code.

export async function POST(request: NextRequest) {
  const userId = await readChallenge(request.cookies.get(CHALLENGE_COOKIE)?.value);
  if (!userId) {
    return NextResponse.json(
      { error: "That took too long. Sign in with your password again.", restart: true },
      { status: 401 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const ip = clientIp(request.headers);
  const meta = requestMeta(request.headers);
  // Per account and per address: 10 wrong codes in 15 minutes pauses this step.
  const keys = [`two-step:user:${userId}`, `two-step:ip:${ip}`];

  try {
    await checkLimit(keys);
  } catch (err) {
    if (err instanceof TooManyAttempts) return NextResponse.json({ error: err.message }, { status: 429 });
    throw err;
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.blocked || !user.totpSecret) {
    return NextResponse.json({ error: "Sign in with your password again.", restart: true }, { status: 401 });
  }

  let method: string | null = null;
  let secret: string;
  try {
    secret = decryptSecret(user.totpSecret);
  } catch (err) {
    if (!(err instanceof SecretBoxError)) throw err;
    await logError(err, { source: "server", path: "/api/login/verify" });
    return NextResponse.json(
      { error: "Two-step sign-in can't be checked on this server right now. Use a recovery code, or ask your FlipTally admin to reset it." },
      { status: 500 }
    );
  }
  const step = matchTotp(secret, code, user.totpLastStep);
  if (step !== null) {
    // Only one request can claim this step, so a code can't be used twice at once.
    const { count } = await prisma.user.updateMany({
      where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    if (count === 1) method = "authenticator app";
  } else if (looksLikeRecoveryCode(code) && (await redeemRecoveryCode(user.id, code))) {
    const left = await recoveryCodesLeft(user.id);
    method = `recovery code (${left} left)`;
  }

  if (!method) {
    await recordFailure(keys);
    await record({ user }, "auth.two_step_failed", { meta });
    return NextResponse.json(
      {
        error: looksLikeRecoveryCode(code)
          ? "That recovery code isn't right, or it's already been used."
          : "That code isn't right. Check the time on your phone is set automatically.",
      },
      { status: 401 }
    );
  }

  await clearLimit(keys);
  await prisma.user.update({ where: { id: user.id }, data: { lastSignInAt: new Date() } });
  const { cookieValue, expiresAt } = await createSession(user.id, { userAgent: meta.userAgent, ip });
  await record({ user }, "auth.signin", { detail: `with ${method}`, meta });

  const res = NextResponse.json({ ok: true, mustChangePassword: user.mustChangePassword });
  res.cookies.set(SESSION_COOKIE, cookieValue, sessionCookieOptions(expiresAt));
  res.cookies.delete(CHALLENGE_COOKIE);
  return res;
}
