import { createHash } from "node:crypto";
import { prisma } from "./prisma";

// The error log. Every server error (src/instrumentation.ts onRequestError, failed
// jobs, caught errors in API routes) and every browser error (/api/errors) lands
// here, grouped: the same error counts up instead of adding rows. Resolve marks a
// group fixed; if it happens again it reopens by itself.

export type ErrorSource = "server" | "browser";

export type ErrorReport = {
  source: ErrorSource;
  message: string;
  stack?: string | null;
  path?: string | null;
  digest?: string | null;
  userAgent?: string | null;
};

/** Numbers, ids and hashes vary between occurrences of the same error; drop them. */
function normaliseMessage(message: string) {
  return message
    .replace(/\b[0-9a-f]{8,}\b/gi, "#")
    .replace(/\bc[a-z0-9]{20,}\b/g, "#") // cuids
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** The first stack line that points at FlipTally's own code, without line/column numbers. */
function topFrame(stack: string | null | undefined) {
  if (!stack) return "";
  const lines = stack.split("\n").slice(1).map((l) => l.trim());
  const own = lines.find((l) => !/node_modules|node:internal|<anonymous>/.test(l)) ?? lines[0] ?? "";
  return own.replace(/:\d+:\d+\)?$/, "").replace(/\?[^\s)]*/, "");
}

export function fingerprint(report: Pick<ErrorReport, "source" | "message" | "stack">) {
  return createHash("sha1")
    .update(`${report.source}|${normaliseMessage(report.message)}|${topFrame(report.stack)}`)
    .digest("hex");
}

/** Records one occurrence. Never throws: logging must not break what it's logging. */
export async function recordError(report: ErrorReport) {
  const message = (report.message || "Unknown error").slice(0, 1000);
  const data = {
    stack: report.stack?.slice(0, 8000) ?? null,
    path: report.path?.slice(0, 300) ?? null,
    digest: report.digest?.slice(0, 100) ?? null,
    userAgent: report.userAgent?.slice(0, 300) ?? null,
  };
  try {
    const fp = fingerprint({ ...report, message });
    const now = new Date();
    const existing = await prisma.errorGroup.findUnique({ where: { fingerprint: fp } });
    if (existing) {
      await prisma.errorGroup.update({
        where: { id: existing.id },
        data: {
          ...data,
          message,
          count: { increment: 1 },
          lastSeen: now,
          // It came back after being resolved: reopen it.
          ...(existing.resolvedAt ? { resolvedAt: null, resolvedBy: null, reopenCount: { increment: 1 } } : {}),
        },
      });
    } else {
      await prisma.errorGroup.create({ data: { ...data, fingerprint: fp, source: report.source, message } });
    }
  } catch (err) {
    console.error("[errors] couldn't record an error", err);
  }
}

/** For server code: log an Error (or anything thrown) with where it happened. */
export async function logError(err: unknown, where: { source?: ErrorSource; path?: string | null; digest?: string | null } = {}) {
  console.error(err);
  const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err));
  const digest = where.digest ?? (typeof err === "object" && err && "digest" in err ? String((err as { digest: unknown }).digest) : null);
  await recordError({ source: where.source ?? "server", message: `${e.name}: ${e.message}`, stack: e.stack, path: where.path, digest });
}

export async function openErrorCount(sinceDays?: number) {
  return prisma.errorGroup.count({
    where: {
      resolvedAt: null,
      ...(sinceDays ? { lastSeen: { gt: new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000) } } : {}),
    },
  });
}

/** Resolved errors that haven't come back for 90 days are removed (a daily job). */
export async function pruneResolvedErrors(days = 90) {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const { count } = await prisma.errorGroup.deleteMany({ where: { resolvedAt: { not: null }, lastSeen: { lt: cutoff } } });
  return count;
}
