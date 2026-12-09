import { pruneAudit } from "./audit";
import { pruneExpired } from "./rateLimit";
import { pruneExpiredSessions } from "./session";

const DAY_MS = 24 * 60 * 60 * 1000;
let started = false;

async function runOnce() {
  try {
    await pruneAudit();
    await pruneExpiredSessions();
    await pruneExpired();
  } catch (err) {
    console.error("[housekeeping] daily prune failed", err);
  }
}

/** Prunes old audit entries, expired sessions and rate-limit rows: a minute after start, then daily. */
export function startHousekeeping() {
  if (started || process.env.NEXT_PHASE === "phase-production-build") return;
  started = true;
  setTimeout(() => {
    void runOnce();
    setInterval(() => void runOnce(), DAY_MS).unref();
  }, 60_000).unref();
}
