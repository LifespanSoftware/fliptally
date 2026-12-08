import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { publicUser } from "@/lib/users";
import UsersAdmin from "./UsersAdmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users · FlipTally admin" };

export default async function UsersPage() {
  const { user: me } = await requireAdmin();
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
  const counts = await prisma.sale.groupBy({ by: ["userId"], _count: { _all: true } });
  const salesByUser = Object.fromEntries(counts.map((c) => [c.userId ?? "", c._count._all]));

  return (
    <div className="px-5 pb-10 pt-6">
      <Link href="/me" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Me
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Users</h1>
      <p className="mt-1 text-sm text-muted">
        Everyone who can sign in to this FlipTally. Each person sees only their own sales.
      </p>
      <UsersAdmin
        meId={me.id}
        initialUsers={users.map((u) => ({ ...publicUser(u), sales: salesByUser[u.id] ?? 0 }))}
      />
    </div>
  );
}
