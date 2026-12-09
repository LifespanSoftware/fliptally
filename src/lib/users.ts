import type { Prisma, User } from "@prisma/client";
import { prisma } from "./prisma";

export const ROLES = ["ADMIN", "USER"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function normaliseEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function emailProblem(email: string): string | null {
  if (!email) return "Enter an email address.";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  return null;
}

export class UserRuleError extends Error {}

type Tx = Prisma.TransactionClient;

function isActiveAdmin(user: Pick<User, "role" | "blocked">) {
  return user.role === "ADMIN" && !user.blocked;
}

/**
 * FlipTally must always keep at least one active (not blocked) admin, so nobody can
 * lock everyone out of the admin area. Call inside the same transaction as the change.
 * `after` is the user as it would be after the change, or null when it is deleted.
 */
export async function assertKeepsAnAdmin(
  tx: Tx,
  before: Pick<User, "id" | "role" | "blocked">,
  after: Pick<User, "role" | "blocked"> | null
) {
  if (!isActiveAdmin(before)) return;
  if (after && isActiveAdmin(after)) return;
  const others = await tx.user.count({
    where: { role: "ADMIN", blocked: false, id: { not: before.id } },
  });
  if (others === 0) {
    throw new UserRuleError(
      "FlipTally needs at least one active admin. Make someone else an admin first."
    );
  }
}

/**
 * Sales from before accounts existed have no owner. They go to the first admin, so
 * an existing single-user install keeps all its data when it moves to accounts.
 */
export async function claimOrphanSales(tx: Tx, userId: string) {
  return tx.sale.updateMany({ where: { userId: null }, data: { userId } });
}

export async function userCount() {
  return prisma.user.count();
}

/** The fields of a user that are safe to send to the browser. */
export function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    blocked: user.blocked,
    mustChangePassword: user.mustChangePassword,
    twoStep: Boolean(user.totpSecret),
    lastSignInAt: user.lastSignInAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}
export type PublicUser = ReturnType<typeof publicUser>;
