import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { User } from "@prisma/client";
import { prisma } from "./prisma";
import { sessionSecret } from "./session";

// Two-step sign-in with an authenticator app (TOTP, RFC 6238: SHA-1, 6 digits,
// 30-second steps, the form every authenticator app supports) plus one-time
// recovery codes for when the phone is lost.

const STEP_SECONDS = 30;
const DIGITS = 6;
const ISSUER = "FlipTally";
export const RECOVERY_CODE_COUNT = 10;

// ---- Base32 (RFC 4648), the format authenticator apps use for secrets ----

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("Invalid base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// ---- TOTP ----

export function newTotpSecret(): string {
  return base32Encode(randomBytes(20)); // 160 bits, as RFC 4226 recommends
}

export function totpAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
  return String(code).padStart(DIGITS, "0");
}

export function currentStep(now = Date.now()) {
  return Math.floor(now / 1000 / STEP_SECONDS);
}

/**
 * Checks a 6-digit code, allowing one step either side for clock drift. Returns the
 * step it matched, or null. Codes at or before `lastStep` are refused so a code
 * someone saw over your shoulder can't be used again.
 */
export function matchTotp(secret: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  const given = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(given)) return null;
  const step = currentStep(now);
  for (const s of [step - 1, step, step + 1]) {
    if (lastStep !== null && s <= lastStep) continue;
    const expected = totpAt(secret, s);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(given))) return s;
  }
  return null;
}

export function otpauthUri(secret: string, email: string) {
  const label = encodeURIComponent(`${ISSUER}:${email}`);
  const params = new URLSearchParams({ secret, issuer: ISSUER, algorithm: "SHA1", digits: String(DIGITS), period: String(STEP_SECONDS) });
  return `otpauth://totp/${label}?${params}`;
}

/** "ABCD EFGH IJKL …" so a person can type the secret by hand. */
export function groupSecret(secret: string) {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

// ---- Recovery codes ----

const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o, 1/l/i

function normaliseRecoveryCode(code: string) {
  return code.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function hashRecoveryCode(code: string) {
  return createHash("sha256").update(normaliseRecoveryCode(code)).digest("hex");
}

export function looksLikeRecoveryCode(code: string) {
  return normaliseRecoveryCode(code).length === 10;
}

/** Replaces the user's recovery codes with new ones and returns them (shown once). */
export async function newRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const raw = Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  await prisma.$transaction([
    prisma.recoveryCode.deleteMany({ where: { userId } }),
    prisma.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })) }),
  ]);
  return codes;
}

/** Uses up a recovery code. True if it was valid and unused. */
export async function redeemRecoveryCode(userId: string, code: string): Promise<boolean> {
  const { count } = await prisma.recoveryCode.updateMany({
    where: { userId, codeHash: hashRecoveryCode(code), usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1;
}

export async function recoveryCodesLeft(userId: string) {
  return prisma.recoveryCode.count({ where: { userId, usedAt: null } });
}

export function twoStepOn(user: Pick<User, "totpSecret">) {
  return Boolean(user.totpSecret);
}

/** Turns two-step off and removes its secrets and recovery codes. */
export async function clearTwoStep(userId: string) {
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, totpLastStep: null },
    }),
    prisma.recoveryCode.deleteMany({ where: { userId } }),
  ]);
}

// ---- The step between password and code ----
// After a correct password, the browser gets a short-lived signed cookie naming the
// user. Only with it (and a valid code) does /api/login/verify create a session.

export const CHALLENGE_COOKIE = "fliptally_two_step";
export const CHALLENGE_MINUTES = 5;

function signChallenge(payload: string, secret: string) {
  return createHmac("sha256", secret).update(`two-step:${payload}`).digest("base64url");
}

export async function makeChallenge(userId: string) {
  const expires = Date.now() + CHALLENGE_MINUTES * 60 * 1000;
  const payload = `${userId}.${expires}`;
  return { value: `${payload}.${signChallenge(payload, await sessionSecret())}`, expires: new Date(expires) };
}

/** The user id from a valid, unexpired challenge cookie, or null. */
export async function readChallenge(value: string | undefined): Promise<string | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [userId, expires, sig] = parts;
  const expected = Buffer.from(signChallenge(`${userId}.${expires}`, await sessionSecret()));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (Number(expires) < Date.now()) return null;
  return userId;
}
