import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import AdminHeader from "@/components/AdminHeader";
import ErrorList from "./ErrorList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Errors · FlipTally admin" };

export default async function ErrorsPage({ searchParams }: PageProps<"/admin/errors">) {
  await requireAdmin();
  const showResolved = (await searchParams).show === "resolved";
  const [groups, openCount, resolvedCount] = await Promise.all([
    prisma.errorGroup.findMany({
      where: { resolvedAt: showResolved ? { not: null } : null },
      orderBy: { lastSeen: "desc" },
      take: 200,
    }),
    prisma.errorGroup.count({ where: { resolvedAt: null } }),
    prisma.errorGroup.count({ where: { resolvedAt: { not: null } } }),
  ]);

  const tab = (active: boolean) =>
    `flex-1 rounded-lg py-1.5 text-center text-sm font-semibold ${active ? "bg-background text-foreground" : "text-muted"}`;

  return (
    <div className="px-5 pb-10 pt-6">
      <AdminHeader
        current="/admin/errors"
        title="Errors"
        intro="Problems on the server and in people's browsers, grouped so the same error counts up. Resolve one once it's fixed; it reopens by itself if it happens again."
      />
      <div className="mt-4 flex gap-1 rounded-xl border border-border bg-surface p-1">
        <Link href="/admin/errors" className={tab(!showResolved)}>
          Open ({openCount})
        </Link>
        <Link href="/admin/errors?show=resolved" className={tab(showResolved)}>
          Resolved ({resolvedCount})
        </Link>
      </div>
      <ErrorList
        resolvedView={showResolved}
        initial={groups.map((g) => ({
          id: g.id,
          source: g.source,
          message: g.message,
          stack: g.stack,
          path: g.path,
          digest: g.digest,
          userAgent: g.userAgent,
          count: g.count,
          firstSeen: g.firstSeen.toISOString(),
          lastSeen: g.lastSeen.toISOString(),
          resolvedAt: g.resolvedAt?.toISOString() ?? null,
          resolvedBy: g.resolvedBy,
          reopenCount: g.reopenCount,
        }))}
      />
    </div>
  );
}
