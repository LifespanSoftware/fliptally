import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { ACTION_GROUPS, actionLabel, auditWhere, retentionDays, type AuditFilter } from "@/lib/audit";
import AdminHeader from "@/components/AdminHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log · FlipTally admin" };

const PAGE_SIZE = 50;

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireAdmin();
  const sp = await searchParams;
  const filter: AuditFilter = { q: one(sp.q), group: one(sp.group), before: one(sp.before) };

  const rows = await prisma.auditEvent.findMany({
    where: auditWhere(filter),
    orderBy: { createdAt: "desc" },
    take: PAGE_SIZE + 1,
  });
  const hasMore = rows.length > PAGE_SIZE;
  const events = rows.slice(0, PAGE_SIZE);

  const query = (extra: Record<string, string>) => {
    const p = new URLSearchParams();
    if (filter.q) p.set("q", filter.q);
    if (filter.group) p.set("group", filter.group);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div className="px-5 pb-10 pt-6">
      <AdminHeader
        current="/admin/audit"
        title="Audit log"
        intro={`Who did what and when: sign-ins (including failed ones), account changes and sales activity. Entries are kept for ${retentionDays()} days.`}
      />

      <form method="get" className="mt-4 flex flex-col gap-2">
        <input name="q" defaultValue={filter.q} placeholder="Search email, action, IP…" className="input" />
        <div className="flex gap-2">
          <select name="group" defaultValue={filter.group} className="input flex-1" aria-label="Show">
            <option value="">Everything</option>
            {ACTION_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-xl bg-brand-dark px-4 font-semibold text-white">
            Search
          </button>
        </div>
      </form>

      <div className="mt-3 flex items-center justify-between text-sm">
        {filter.q || filter.group || filter.before ? (
          <Link href="/admin/audit" className="font-semibold text-brand">
            Clear filters
          </Link>
        ) : (
          <span className="text-muted">Newest first</span>
        )}
        <a href={`/api/admin/audit/export${query({})}`} download className="font-semibold text-brand">
          Export CSV
        </a>
      </div>

      {events.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-border bg-surface p-4 text-center text-sm text-muted">
          Nothing matches.
        </p>
      ) : (
        <ul className="mt-3 overflow-hidden rounded-2xl border border-border bg-surface">
          {events.map((e, i) => {
            const failed = ["auth.signin_failed", "auth.two_step_failed", "auth.rate_limited", "auth.signin_blocked"].includes(e.action);
            return (
              <li key={e.id} className={`px-4 py-3 ${i === events.length - 1 ? "" : "border-b border-border"}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className={`text-sm font-semibold ${failed ? "text-accent" : ""}`}>{actionLabel(e.action)}</p>
                  <time dateTime={e.createdAt.toISOString()} className="shrink-0 text-xs text-muted">
                    {e.createdAt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}
                  </time>
                </div>
                <p className="mt-0.5 truncate text-sm">
                  <span className="text-muted">{e.actorType === "anonymous" ? "Tried as " : e.actorType === "system" ? "Server: " : e.actorType === "claude" ? "Claude: " : "By "}</span>
                  {e.actorEmail ?? "unknown"}
                  {e.targetLabel && e.targetLabel !== e.actorEmail && (
                    <>
                      <span className="text-muted"> → </span>
                      {e.targetLabel}
                    </>
                  )}
                </p>
                {e.detail && <p className="mt-0.5 text-xs text-muted">{e.detail}</p>}
                {e.ip && <p className="mt-0.5 font-mono text-[11px] text-muted">{e.ip}</p>}
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <Link
          href={`/admin/audit${query({ before: events[events.length - 1].createdAt.toISOString() })}`}
          className="mt-4 block w-full rounded-xl border border-border bg-surface py-3 text-center font-semibold"
        >
          Older entries
        </Link>
      )}
    </div>
  );
}
