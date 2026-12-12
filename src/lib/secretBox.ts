import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// Encryption for secrets kept in the database (two-step secrets, the session signing
// secret, and later S3/email/Knowledge Bank keys): AES-256-GCM, stored as
// "enc:v1:<base64 of iv | tag | ciphertext>".
//
// The key comes from FLIPTALLY_ENCRYPTION_KEY if set (recommended: then a copy of the
// whole data volume still doesn't reveal the secrets). Otherwise a random key is made
// once and kept in a file next to the database, readable only by the app, so a copied
// database file or a database-only backup doesn't reveal them.

const PREFIX = "enc:v1:";
export const KEY_FILE_NAME = "fliptally-encryption.key";

export class SecretBoxError extends Error {}

/** Folder of the SQLite file: "file:/data/fliptally.db" -> /data; relative paths are from prisma/. */
export function databaseDir(): string {
  const url = process.env.DATABASE_URL ?? "";
  const file = url.startsWith("file:") ? url.slice(5).split("?")[0] : "";
  if (!file) return path.join(process.cwd(), "prisma");
  return path.dirname(path.isAbsolute(file) ? file : path.join(process.cwd(), "prisma", file));
}

export function keyFilePath() {
  return path.join(databaseDir(), KEY_FILE_NAME);
}

type KeyInfo = { key: Buffer; source: "env" | "file"; fingerprint: string };
let cached: KeyInfo | null = null;

function loadKey(): KeyInfo {
  if (cached) return cached;
  const fromEnv = process.env.FLIPTALLY_ENCRYPTION_KEY;
  let key: Buffer;
  let source: KeyInfo["source"];
  if (fromEnv && fromEnv.length >= 16) {
    // Any long random string works; it is stretched to 32 bytes.
    key = createHash("sha256").update(fromEnv).digest();
    source = "env";
  } else {
    const file = keyFilePath();
    if (existsSync(file)) {
      key = Buffer.from(readFileSync(file, "utf8").trim(), "base64");
      if (key.length !== 32) throw new SecretBoxError(`${file} doesn't hold a valid key.`);
    } else {
      key = randomBytes(32);
      mkdirSync(path.dirname(file), { recursive: true });
      try {
        // "wx": never overwrite a key, even if two requests get here at once.
        writeFileSync(file, key.toString("base64") + "\n", { mode: 0o600, flag: "wx" });
        chmodSync(file, 0o600);
        console.info(`[secrets] made a new encryption key at ${file}`);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
        key = Buffer.from(readFileSync(file, "utf8").trim(), "base64");
      }
    }
    source = "file";
  }
  const fingerprint = createHash("sha256").update(key).digest("hex").slice(0, 8);
  return (cached = { key, source, fingerprint });
}

/** Where the key comes from, for the status page. Never the key itself. */
export function keyInfo(): { source: "env" | "file"; fingerprint: string; file: string | null } {
  const k = loadKey();
  return { source: k.source, fingerprint: k.fingerprint, file: k.source === "file" ? keyFilePath() : null };
}

export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

export function encryptSecret(plain: string): string {
  const { key } = loadKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/**
 * Decrypts a stored secret. A value without the prefix is one saved before encryption
 * existed and is returned as it is (src/lib/jobs.ts encrypts those at start-up).
 * Throws SecretBoxError if the key is wrong (e.g. the key file was lost).
 */
export function decryptSecret(stored: string): string {
  if (!isEncrypted(stored)) return stored;
  const { key } = loadKey();
  const raw = Buffer.from(stored.slice(PREFIX.length), "base64");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    throw new SecretBoxError("A stored secret can't be decrypted: the encryption key has changed or was lost.");
  }
}
