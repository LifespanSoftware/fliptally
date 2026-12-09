import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { publicUser } from "@/lib/users";
import UsersAdmin from "./UsersAdmin";
import AdminHeader from "@/components/AdminHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users · FlipTally admin" };

export default async function UsersPage() {
  const { user: me } = await requireAdmin();
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
  const counts = await prisma.sale.groupBy({ by: ["userId"], _count: { _all: true } });
  const salesByUser = Object.fromEntries(counts.map((c) => [c.userId ?? "", c._count._all]));
  const sessionCounts = await prisma.session.groupBy({
    by: ["userId"],
    where: { expiresAt: { gt: new Date() } },
    _count: { _all: true },
  });
  const devicesByUser = Object.fromEntries(sessionCounts.map((c) => [c.userId, c._count._all]));

  return (
    <div className="px-5 pb-10 pt-6">
      <AdminHeader
        current="/admin/users"
        title="Users"
        intro="Everyone who can sign in to this FlipTally. Each person sees only their own sales."
      />
      <UsersAdmin
        meId={me.id}
        initialUsers={users.map((u) => ({ ...publicUser(u), sales: salesByUser[u.id] ?? 0, devices: devicesByUser[u.id] ?? 0 }))}
      />
    </div>
  );
}
