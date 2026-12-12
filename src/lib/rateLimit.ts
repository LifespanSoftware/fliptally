import { prisma } from "./prisma";

// Failed sign-ins are counted per IP address (and per email, so one address can't
// be guessed from many IPs), in the database so a restart doesn't reset them.
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

export class TooManyAttempts extends Error {
  constructor(public retryAfterSeconds: number) {
    super(
      `Too many sign-in attempts. Try again in ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} minute${
        retryAfterSeconds > 60 ? "s" : ""
      }.`
    );
  }
}

export function signInKeys(ip: string, email: string) {
  return [`signin:ip:${ip}`, `signin:email:${email}`];
}

/** Throws TooManyAttempts if any key is over the limit. */
export async function checkLimit(keys: string[], max = MAX_FAILURES) {
  const now = Date.now();
  const rows = await prisma.rateLimit.findMany({ where: { key: { in: keys } } });
  for (const row of rows) {
    const resetAt = row.resetAt.getTime();
    if (resetAt > now && row.count >= max) {
      throw new TooManyAttempts(Math.ceil((resetAt - now) / 1000));
    }
  }
}

export async function recordFailure(keys: string[]) {
  const now = new Date();
  for (const key of keys) {
    const row = await prisma.rateLimit.findUnique({ where: { key } });
    if (!row || row.resetAt <= now) {
      await prisma.rateLimit.upsert({
        where: { key },
        create: { key, count: 1, resetAt: new Date(now.getTime() + WINDOW_MS) },
        update: { count: 1, resetAt: new Date(now.getTime() + WINDOW_MS) },
      });
    } else {
      await prisma.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
    }
  }
}

export async function clearLimit(keys: string[]) {
  await prisma.rateLimit.deleteMany({ where: { key: { in: keys } } });
}

export async function pruneExpired() {
  await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
}
