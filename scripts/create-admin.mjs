#!/usr/bin/env node
// Locked-out recovery: makes (or restores) an admin account from the server's shell.
//
//   node scripts/create-admin.mjs --email you@example.com [--name "Your Name"]
//   docker exec -it fliptally node scripts/create-admin.mjs --email you@example.com
//
// If the account exists it becomes an active admin (unblocked) with a new temporary
// password, and all its sessions end. If it doesn't, it's created. Either way the
// temporary password is printed once and must be changed at the next sign-in, and
// two-step sign-in is turned off (in case the phone was lost). When
// this creates the very first account, sales from before accounts existed go to it.
//
// The password hash format must match src/lib/password.ts.
import { randomBytes, scrypt as scryptCb } from "node:crypto";
import { PrismaClient } from "@prisma/client";

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const email = String(arg("email") ?? "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: node scripts/create-admin.mjs --email you@example.com [--name "Your Name"]');
  process.exit(1);
}
const name = (arg("name") ?? email.split("@")[0]).trim().slice(0, 100);

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

function hashPassword(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(`scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`)
    )
  );
}

function temporaryPassword() {
  const words = ["amber", "birch", "cedar", "delta", "ember", "fable", "grove", "harbor", "ivory", "juniper", "kite", "lumen", "maple", "north", "olive", "pebble", "quill", "river", "sable", "tidal", "umber", "violet", "willow", "yarrow"];
  const bytes = randomBytes(8);
  const word = (i) => words[bytes[i] % words.length];
  const num = (i) => String(bytes.readUInt16BE(i) % 10000).padStart(4, "0");
  return `${word(0)}-${num(1)}-${word(3)}-${num(4)}`;
}

const password = temporaryPassword();
const prisma = new PrismaClient();
try {
  const passwordHash = await hashPassword(password);
  const result = await prisma.$transaction(async (tx) => {
    const first = (await tx.user.count()) === 0;
    const existing = await tx.user.findUnique({ where: { email } });
    const user = existing
      ? await tx.user.update({
          where: { email },
          data: {
            role: "ADMIN",
            blocked: false,
            passwordHash,
            mustChangePassword: true,
            totpSecret: null,
            totpPendingSecret: null,
            totpEnabledAt: null,
            totpLastStep: null,
          },
        })
      : await tx.user.create({
          data: { email, name, role: "ADMIN", passwordHash, mustChangePassword: true },
        });
    await tx.session.deleteMany({ where: { userId: user.id } });
    const hadTwoStep = Boolean(existing?.totpSecret);
    await tx.recoveryCode.deleteMany({ where: { userId: user.id } });
    const claimed = first
      ? (await tx.sale.updateMany({ where: { userId: null }, data: { userId: user.id } })).count
      : 0;
    // Same shape as src/lib/audit.ts record().
    await tx.auditEvent.create({
      data: {
        actorType: "system",
        actorEmail: "create-admin command",
        action: "admin.recovered",
        targetType: "user",
        targetId: user.id,
        targetLabel: email,
        detail: `${existing ? "existing account made an active admin" : "new admin account"}, temporary password${hadTwoStep ? ", two-step sign-in turned off" : ""}${claimed ? `, ${claimed} existing sale(s) given to it` : ""}`,
      },
    });
    return { created: !existing, claimed, hadTwoStep };
  });

  console.log(`${result.created ? "Created" : "Restored"} admin ${email}.`);
  if (result.hadTwoStep) console.log("Two-step sign-in was turned off; set it up again from Me → Two-step sign-in.");
  if (result.claimed) console.log(`${result.claimed} existing sale(s) now belong to this account.`);
  console.log(`Temporary password: ${password}`);
  console.log("Sign in with it; FlipTally will ask for a new password straight away.");
} finally {
  await prisma.$disconnect();
}
