import { prisma } from "./prisma";
import { pruneAudit, retentionDays } from "./audit";
import { logError, pruneResolvedErrors } from "./errors";
import { pruneExpired } from "./rateLimit";
import { pruneExpiredSessions } from "./session";
import { encryptSecret, isEncrypted } from "./secretBox";

// Every background job, its schedule, and a small scheduler. The admin Scheduled
// jobs page lists these with their last run, next run and result, and can run one
// now. Runs are kept in JobState so they survive restarts.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type Job = {
  id: string;
  name: string;
  description: string;
  every: number; // ms between runs
  everyLabel: string;
  run: () => Promise<string>; // returns a short result message
};

export const JOBS: Job[] = [
  {
    id: "prune-audit",
    name: "Tidy the audit log",
    description: `Removes audit log entries older than ${retentionDays()} days (FLIPTALLY_AUDIT_DAYS).`,
    every: DAY,
    everyLabel: "Daily",
    run: async () => {
      const n = await pruneAudit();
      return n ? `Removed ${n} old entr${n === 1 ? "y" : "ies"}` : "Nothing to remove";
    },
  },
  {
    id: "prune-sign-ins",
    name: "Tidy sign-ins",
    description: "Removes expired sessions and old sign-in attempt counters.",
    every: 6 * HOUR,
    everyLabel: "Every 6 hours",
    run: async () => {
      const before = await prisma.session.count();
      await pruneExpiredSessions();
      await pruneExpired();
      const removed = before - (await prisma.session.count());
      return removed > 0 ? `Removed ${removed} expired session${removed === 1 ? "" : "s"}` : "No expired sessions";
    },
  },
  {
    id: "prune-errors",
    name: "Tidy the error log",
    description: "Removes resolved errors that haven't come back for 90 days.",
    every: DAY,
    everyLabel: "Daily",
    run: async () => {
      const n = await pruneResolvedErrors();
      return n ? `Removed ${n} old resolved error${n === 1 ? "" : "s"}` : "Nothing to remove";
    },
  },
  {
    id: "encrypt-secrets",
    name: "Encrypt stored secrets",
    description: "Encrypts any two-step secrets saved before encryption existed. Also runs at start-up.",
    every: DAY,
    everyLabel: "Daily and at start-up",
    run: async () => {
      const users = await prisma.user.findMany({
        where: { OR: [{ totpSecret: { not: null } }, { totpPendingSecret: { not: null } }] },
        select: { id: true, totpSecret: true, totpPendingSecret: true },
      });
      let n = 0;
      for (const u of users) {
        const data: { totpSecret?: string; totpPendingSecret?: string } = {};
        if (u.totpSecret && !isEncrypted(u.totpSecret)) data.totpSecret = encryptSecret(u.totpSecret);
        if (u.totpPendingSecret && !isEncrypted(u.totpPendingSecret)) data.totpPendingSecret = encryptSecret(u.totpPendingSecret);
        if (Object.keys(data).length) {
          await prisma.user.update({ where: { id: u.id }, data });
          n++;
        }
      }
      return n ? `Encrypted secrets for ${n} account${n === 1 ? "" : "s"}` : "All secrets already encrypted";
    },
  },
];

export function findJob(id: string) {
  return JOBS.find((j) => j.id === id) ?? null;
}

const running = new Set<string>();

export type RunResult = { ok: boolean; message: string; durationMs: number };

/** Runs a job now (scheduled or "Run now"), records the result, and schedules the next run. */
export async function runJob(job: Job): Promise<RunResult> {
  if (running.has(job.id)) return { ok: false, message: "Already running", durationMs: 0 };
  running.add(job.id);
  const started = new Date();
  await prisma.jobState.upsert({
    where: { id: job.id },
    create: { id: job.id, lastStartedAt: started },
    update: { lastStartedAt: started },
  });
  let result: RunResult;
  try {
    const message = await job.run();
    result = { ok: true, message, durationMs: Date.now() - started.getTime() };
  } catch (err) {
    await logError(err, { path: `job:${job.id}` });
    const message = err instanceof Error ? err.message : String(err);
    result = { ok: false, message: message.slice(0, 500), durationMs: Date.now() - started.getTime() };
  } finally {
    running.delete(job.id);
  }
  await prisma.jobState.update({
    where: { id: job.id },
    data: {
      lastFinishedAt: new Date(),
      lastResult: result.ok ? "ok" : "failed",
      lastMessage: result.message,
      lastDurationMs: result.durationMs,
      nextRunAt: new Date(Date.now() + job.every),
    },
  });
  return result;
}

export function isRunning(id: string) {
  return running.has(id);
}

/** A job is overdue when its next run is more than 15 minutes late (the scheduler isn't running). */
export function isOverdue(nextRunAt: Date | null | undefined) {
  return Boolean(nextRunAt && nextRunAt.getTime() < Date.now() - 15 * MINUTE);
}

let started = false;

async function tick() {
  const states = new Map((await prisma.jobState.findMany()).map((s) => [s.id, s]));
  for (const job of JOBS) {
    const next = states.get(job.id)?.nextRunAt;
    if (!next || next.getTime() <= Date.now()) await runJob(job);
  }
}

/** Starts the scheduler (from src/instrumentation.ts): checks once a minute for jobs that are due. */
export function startScheduler() {
  if (started || process.env.NEXT_PHASE === "phase-production-build") return;
  started = true;
  // Start-up: encrypt any old secrets straight away; everything else waits a minute.
  const enc = findJob("encrypt-secrets");
  if (enc) setTimeout(() => void runJob(enc).catch(() => null), 5_000).unref();
  const loop = () => void tick().catch((err) => logError(err, { path: "job:scheduler" }));
  setTimeout(() => {
    loop();
    setInterval(loop, MINUTE).unref();
  }, MINUTE).unref();
}
