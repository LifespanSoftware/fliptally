import path from "node:path";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { APP_VERSION } from "@/lib/version";
import { latestReleasedVersion, readChangelog } from "@/lib/changelog";
import { JOBS, isOverdue } from "@/lib/jobs";
import { openErrorCount } from "@/lib/errors";
import { keyInfo } from "@/lib/secretBox";
import { databaseSize, diskSpace } from "@/lib/system";
import AdminHeader from "@/components/AdminHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Status · FlipTally admin" };

type Notice = { level: "problem" | "tip"; title: string; detail: string; href?: string };

const GB = 1024 ** 3;

function formatBytes(n: number) {
  if (n >= GB) return `${(n / GB).toFixed(1)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function formatUptime(seconds: number) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d) return `${d} day${d === 1 ? "" : "s"}, ${h} h`;
  if (h) return `${h} h ${m} min`;
  return `${m} min`;
}

async function counts() {
  try {
    const now = new Date();
    const [users, admins, adminsWithoutTwoStep, sales, sessions, audit] = await Promise.all([
      prisma.user.count({ where: { blocked: false } }),
      prisma.user.count({ where: { role: "ADMIN", blocked: false } }),
      prisma.user.findMany({ where: { role: "ADMIN", blocked: false, totpEnabledAt: null }, select: { email: true } }),
      prisma.sale.count(),
      prisma.session.count({ where: { expiresAt: { gt: now } } }),
      prisma.auditEvent.count(),
    ]);
    return { users, admins, adminsWithoutTwoStep, sales, sessions, audit };
  } catch {
    return null;
  }
}

export default async function StatusPage() {
  await requireAdmin();
  const [c, openErrors, recentErrors, jobStates] = await Promise.all([
    counts(),
    prisma.errorGroup.count({ where: { resolvedAt: null } }).catch(() => 0),
    openErrorCount(1).catch(() => 0),
    prisma.jobState.findMany().catch(() => []),
  ]);
  const states = new Map(jobStates.map((s) => [s.id, s]));
  const space = diskSpace();
  const dbSize = databaseSize();
  let key: ReturnType<typeof keyInfo> | null = null;
  let keyError: string | null = null;
  try {
    key = keyInfo();
  } catch (err) {
    keyError = err instanceof Error ? err.message : String(err);
  }
  const latest = latestReleasedVersion(readChangelog());

  const notices: Notice[] = [];
  if (!c) notices.push({ level: "problem", title: "The database isn't answering", detail: "FlipTally couldn't read its database. Check the volume and DATABASE_URL." });
  if (openErrors)
    notices.push({
      level: "problem",
      title: `${openErrors} open error${openErrors === 1 ? "" : "s"}`,
      detail: recentErrors ? `${recentErrors} happened in the last 24 hours.` : "None in the last 24 hours. Resolve them once they're dealt with.",
      href: "/admin/errors",
    });
  for (const job of JOBS) {
    const s = states.get(job.id);
    if (s?.lastResult === "failed") notices.push({ level: "problem", title: `Job failed: ${job.name}`, detail: s.lastMessage ?? "", href: "/admin/jobs" });
    else if (isOverdue(s?.nextRunAt)) notices.push({ level: "problem", title: `Job overdue: ${job.name}`, detail: "The scheduler may not be running.", href: "/admin/jobs" });
  }
  if (space && (space.free < GB || space.free / space.total < 0.1))
    notices.push({ level: "problem", title: "Disk nearly full", detail: `${formatBytes(space.free)} free of ${formatBytes(space.total)} where the database lives.` });
  if (keyError) notices.push({ level: "problem", title: "Encryption key problem", detail: keyError });
  if (process.env.FLIPTALLY_PASSCODE && c?.admins)
    notices.push({ level: "problem", title: "Remove FLIPTALLY_PASSCODE", detail: "The old shared passcode is still set. Your admin account exists, so it's no longer needed; remove it in Dokploy and redeploy." });

  if (key?.source === "file")
    notices.push({
      level: "tip",
      title: "Back up the encryption key",
      detail: `Two-step secrets are encrypted with ${keyName(key.file)}, next to the database. Back it up with the database, or set FLIPTALLY_ENCRYPTION_KEY instead. Without it, everyone with two-step needs a recovery code.`,
    });
  const envKey = process.env.FLIPTALLY_ENCRYPTION_KEY;
  if (envKey && envKey.length < 16)
    notices.push({ level: "problem", title: "FLIPTALLY_ENCRYPTION_KEY is too short", detail: "It needs 16 or more characters, so FlipTally is using the key file instead." });
  if (latest && latest !== APP_VERSION)
    notices.push({ level: "tip", title: "Version and changelog differ", detail: `package.json says ${APP_VERSION}, the newest changelog release is ${latest}.` });
  if (c?.adminsWithoutTwoStep.length)
    notices.push({
      level: "tip",
      title: "Turn on two-step sign-in",
      detail: `${c.adminsWithoutTwoStep.map((a) => a.email).join(", ")} ${c.adminsWithoutTwoStep.length === 1 ? "is an admin" : "are admins"} without it.`,
      href: "/account/two-step",
    });
  if (process.env.FLIPTALLY_INSECURE_COOKIES === "1")
    notices.push({ level: "tip", title: "Cookies aren't marked secure", detail: "FLIPTALLY_INSECURE_COOKIES=1 is set. Use it only for testing without HTTPS." });

  const problems = notices.filter((n) => n.level === "problem");
  const tips = notices.filter((n) => n.level === "tip");

  const rows: [string, string][] = [
    ["Version", `v${APP_VERSION}`],
    ["Running for", formatUptime(process.uptime())],
    ["Node.js", process.version],
    ["Database", c ? `OK${dbSize !== null ? ` · ${formatBytes(dbSize)}` : ""}` : "Not answering"],
    ["Disk free", space ? `${formatBytes(space.free)} of ${formatBytes(space.total)}` : "Unknown"],
    ["Encryption key", key ? `${key.source === "env" ? "FLIPTALLY_ENCRYPTION_KEY" : "Key file"} · ${key.fingerprint}` : "Problem"],
  ];
  if (c)
    rows.push(
      ["Users", `${c.users} (${c.admins} admin${c.admins === 1 ? "" : "s"})`],
      ["Sales", String(c.sales)],
      ["Signed-in devices", String(c.sessions)],
      ["Audit log entries", String(c.audit)]
    );

  return (
    <div className="px-5 pb-10 pt-6">
      <AdminHeader current="/admin" title="Status" intro="How this FlipTally is doing. Anything that needs you comes first." />

      <section className="mt-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Needs attention</h2>
        {problems.length === 0 ? (
          <p className="mt-2 rounded-2xl border border-border bg-brand-light p-4 text-sm font-semibold text-brand-dark">All good. Nothing needs you right now.</p>
        ) : (
          <NoticeList notices={problems} />
        )}
      </section>

      {tips.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Worth doing</h2>
          <NoticeList notices={tips} />
        </section>
      )}

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Details</h2>
        <dl className="mt-2 divide-y divide-border rounded-2xl border border-border bg-surface">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">
          Uptime monitors can check <span className="font-mono">/api/health</span> (no sign-in needed). See what changed in{" "}
          <Link href="/changelog" className="font-semibold text-brand">
            the changelog
          </Link>
          .
        </p>
      </section>
    </div>
  );
}

function keyName(file: string | null) {
  return file ? path.basename(file) : "a key file";
}

function NoticeList({ notices }: { notices: Notice[] }) {
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {notices.map((n) => {
        const body = (
          <>
            <p className={`font-semibold ${n.level === "problem" ? "text-accent" : ""}`}>{n.title}</p>
            {n.detail && <p className="mt-0.5 break-words text-sm text-muted">{n.detail}</p>}
          </>
        );
        const cls = `block rounded-2xl border p-4 ${n.level === "problem" ? "border-accent/40 bg-accent-light" : "border-border bg-surface"}`;
        return (
          <li key={n.title}>
            {n.href ? (
              <Link href={n.href} className={cls}>
                {body}
              </Link>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
