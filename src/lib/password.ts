import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

// Passwords are hashed with scrypt (built into Node, no native add-on to build).
// Stored as "scrypt$N$r$p$saltB64$hashB64" so the cost can be raised later
// without breaking existing hashes. scripts/create-admin.mjs writes the same format.
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

export const MIN_PASSWORD_LENGTH = 10;

function scrypt(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password.normalize("NFKC"), salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key)
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), Number(n), Number(r), Number(p));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A hash of a random password, so a dummy verify takes as long as a real one. */
let dummyHash: Promise<string> | null = null;
export function dummyPasswordHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
  return dummyHash;
}

/** Returns an error message, or null when the password is acceptable. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > 200) return "That password is too long.";
  return null;
}

/** Readable temporary password, e.g. "kite-4821-moss-7390", for an admin to pass on. */
export function temporaryPassword(): string {
  const words = ["amber", "birch", "cedar", "delta", "ember", "fable", "grove", "harbor", "ivory", "juniper", "kite", "lumen", "maple", "north", "olive", "pebble", "quill", "river", "sable", "tidal", "umber", "violet", "willow", "yarrow"];
  const bytes = randomBytes(8);
  const word = (i: number) => words[bytes[i] % words.length];
  const num = (i: number) => String(bytes.readUInt16BE(i) % 10000).padStart(4, "0");
  return `${word(0)}-${num(1)}-${word(3)}-${num(4)}`;
}
