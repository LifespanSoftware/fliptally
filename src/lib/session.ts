import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "./prisma";
import { decryptSecret, encryptSecret, isEncrypted, SecretBoxError } from "./secretBox";

// The session cookie is "<token>.<hmac>": a random 32-byte token, signed with the
// server secret. The database keeps only the SHA-256 of the token (Session.id), so
// sessions can be ended one at a time (sign out, block, password reset) and all at
// once by changing the secret.
export const SESSION_COOKIE = "fliptally_session";
export const SESSION_DAYS = 30;
const SECRET_KEY = "sessionSecret";

let cachedSecret: string | null = null;

/** FLIPTALLY_SECRET if set, otherwise a random secret generated once and kept in the database. */
export async function sessionSecret(): Promise<string> {
  const fromEnv = process.env.FLIPTALLY_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (cachedSecret) return cachedSecret;
  const existing = await prisma.appConfig.findUnique({ where: { key: SECRET_KEY } });
  if (existing) {
    try {
      const value = decryptSecret(existing.value);
      if (!isEncrypted(existing.value)) {
        // Saved before secrets were encrypted: encrypt it now.
        await prisma.appConfig.update({ where: { key: SECRET_KEY }, data: { value: encryptSecret(value) } });
      }
      return (cachedSecret = value);
    } catch (err) {
      if (!(err instanceof SecretBoxError)) throw err;
      // The encryption key changed: make a new signing secret (everyone signs in again).
      console.warn("[session] couldn't decrypt the session secret; making a new one");
      const value = randomBytes(32).toString("base64url");
      await prisma.appConfig.update({ where: { key: SECRET_KEY }, data: { value: encryptSecret(value) } });
      return (cachedSecret = value);
    }
  }
  const value = randomBytes(32).toString("base64url");
  // upsert with an empty update keeps whichever secret was written first if two
  // requests race on a fresh install.
  const row = await prisma.appConfig.upsert({
    where: { key: SECRET_KEY },
    create: { key: SECRET_KEY, value: encryptSecret(value) },
    update: {},
  });
  return (cachedSecret = decryptSecret(row.value));
}

function sign(token: string, secret: string) {
  return createHmac("sha256", secret).update(token).digest("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  userId: string,
  meta: { userAgent?: string | null; ip?: string | null }
): Promise<{ cookieValue: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({
    data: {
      id: hashToken(token),
      userId,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
      ip: meta.ip?.slice(0, 64) ?? null,
    },
  });
  return { cookieValue: `${token}.${sign(token, await sessionSecret())}`, expiresAt };
}

/** Checks the signature and returns the Session.id the cookie refers to, or null. */
export async function sessionIdFromCookie(cookieValue: string | undefined): Promise<string | null> {
  if (!cookieValue) return null;
  const dot = cookieValue.indexOf(".");
  if (dot <= 0) return null;
  const token = cookieValue.slice(0, dot);
  const given = Buffer.from(cookieValue.slice(dot + 1));
  const expected = Buffer.from(sign(token, await sessionSecret()));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return hashToken(token);
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.FLIPTALLY_INSECURE_COOKIES !== "1",
    expires: expiresAt,
    path: "/",
  };
}

export async function endSessionsForUser(userId: string, exceptSessionId?: string) {
  await prisma.session.deleteMany({
    where: { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
  });
}

export async function pruneExpiredSessions() {
  await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
