import type { Prisma, User } from "@prisma/client";
import { prisma } from "./prisma";
import { clientIp } from "./auth";

// The audit log: who did what and when. record() never throws, so a logging
// problem can't break the action being logged; it reports to the server log instead.

export const ACTION_LABELS: Record<string, string> = {
  "auth.setup": "Set up FlipTally (first admin)",
  "auth.signin": "Signed in",
  "auth.signin_failed": "Failed sign-in",
  "auth.two_step_failed": "Wrong two-step code",
  "auth.signin_blocked": "Sign-in refused: account blocked",
  "auth.rate_limited": "Sign-in paused: too many attempts",
  "auth.signout": "Signed out",
  "auth.signout_others": "Signed out other devices",
  "auth.device_signed_out": "Signed out a device",
  "account.password_changed": "Changed own password",
  "account.two_step_enabled": "Turned on two-step sign-in",
  "account.two_step_disabled": "Turned off two-step sign-in",
  "account.recovery_codes_new": "Made new recovery codes",
  "user.created": "Added a user",
  "user.updated": "Edited a user",
  "user.blocked": "Blocked a user",
  "user.unblocked": "Unblocked a user",
  "user.deleted": "Deleted a user",
  "user.password_reset": "Reset a user's password",
  "user.signed_out": "Signed a user out everywhere",
  "user.two_step_reset": "Reset a user's two-step sign-in",
  "admin.recovered": "Admin restored from the server command",
  "sale.created": "Added a sale",
  "sale.updated": "Edited a sale",
  "sale.deleted": "Deleted a sale",
  "sales.imported": "Imported sales from CSV",
  "sales.exported": "Exported sales",
  "audit.exported": "Exported the audit log",
  "error.resolved": "Resolved an error",
  "error.reopened": "Reopened an error",
  "job.run": "Ran a scheduled job",
  "audit.pruned": "Removed old audit entries",
};

/** Filter groups for the audit page, by action prefix. */
export const ACTION_GROUPS = [
  { value: "auth.", label: "Sign-in" },
  { value: "fail", label: "Failed sign-ins" },
  { value: "user.", label: "Users" },
  { value: "account.", label: "Passwords" },
  { value: "sale", label: "Sales" },
  { value: "admin.", label: "Recovery" },
  { value: "audit.", label: "Audit log" },
  { value: "error.", label: "Errors" },
  { value: "job.", label: "Jobs" },
] as const;

export function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? action;
}

export type RequestMeta = { ip?: string | null; userAgent?: string | null };

export function requestMeta(headers: Headers): RequestMeta {
  const ip = clientIp(headers);
  return { ip: ip === "unknown" ? null : ip, userAgent: headers.get("user-agent") };
}

type Actor =
  | { user: Pick<User, "id" | "email"> }
  | { anonymous: true; email?: string | null }
  | { system: string }
  | { claude: string };

type Target = { type: string; id?: string | null; label?: string | null };

export async function record(
  actor: Actor,
  action: string,
  opts: { target?: Target; detail?: string | null; meta?: RequestMeta } = {}
) {
  const data: Prisma.AuditEventCreateInput = {
    action,
    targetType: opts.target?.type ?? null,
    targetId: opts.target?.id ?? null,
    targetLabel: opts.target?.label?.slice(0, 200) ?? null,
    detail: opts.detail?.slice(0, 1000) ?? null,
    ip: opts.meta?.ip?.slice(0, 64) ?? null,
    userAgent: opts.meta?.userAgent?.slice(0, 300) ?? null,
    ...("user" in actor
      ? { actorType: "user", actorId: actor.user.id, actorEmail: actor.user.email }
      : "anonymous" in actor
        ? { actorType: "anonymous", actorEmail: actor.email?.slice(0, 254) || null }
        : "system" in actor
          ? { actorType: "system", actorEmail: actor.system }
          : { actorType: "claude", actorEmail: actor.claude }),
  };
  try {
    await prisma.auditEvent.create({ data });
  } catch (err) {
    console.error("[audit] couldn't record", action, err);
  }
}

/** "role: User → Admin, email: a@x.com → b@x.com" for the fields that changed. */
export function describeChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: Record<string, string>,
  show: (key: string, value: unknown) => string = (_k, v) => String(v)
) {
  return Object.entries(fields)
    .filter(([key]) => key in after && before[key] !== after[key])
    .map(([key, label]) => `${label}: ${show(key, before[key])} → ${show(key, after[key])}`)
    .join(", ");
}

// ---- Searching ----

export type AuditFilter = { q?: string; group?: string; before?: string };

export function auditWhere(filter: AuditFilter): Prisma.AuditEventWhereInput {
  const and: Prisma.AuditEventWhereInput[] = [];
  const q = filter.q?.trim();
  if (q) {
    // SQLite's LIKE is case-insensitive for ASCII, so "contains" is too.
    and.push({
      OR: [
        { action: { contains: q } },
        { actorEmail: { contains: q } },
        { targetLabel: { contains: q } },
        { detail: { contains: q } },
        { ip: { contains: q } },
        // Let people search by the words they see ("failed sign-in"), not only action codes.
        ...Object.entries(ACTION_LABELS)
          .filter(([, label]) => label.toLowerCase().includes(q.toLowerCase()))
          .map(([action]) => ({ action })),
      ],
    });
  }
  if (filter.group === "fail") {
    and.push({ action: { in: ["auth.signin_failed", "auth.two_step_failed", "auth.rate_limited", "auth.signin_blocked"] } });
  } else if (filter.group) {
    and.push(
      filter.group.endsWith(".") || filter.group === "sale"
        ? { action: { startsWith: filter.group } }
        : { action: filter.group }
    );
  }
  if (filter.before) {
    const d = new Date(filter.before);
    if (!Number.isNaN(d.getTime())) and.push({ createdAt: { lt: d } });
  }
  return and.length ? { AND: and } : {};
}

// ---- Pruning ----

/** How long entries are kept: FLIPTALLY_AUDIT_DAYS, default a year, at least 30 days. */
export function retentionDays() {
  const n = Number(process.env.FLIPTALLY_AUDIT_DAYS);
  return Number.isFinite(n) && n >= 30 ? Math.floor(n) : 365;
}

export async function pruneAudit() {
  const days = retentionDays();
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const { count } = await prisma.auditEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  if (count > 0) {
    await record({ system: "daily prune" }, "audit.pruned", {
      detail: `${count} entr${count === 1 ? "y" : "ies"} older than ${days} days`,
    });
  }
  return count;
}
