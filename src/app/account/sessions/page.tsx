import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { deviceLabel } from "@/lib/devices";
import SessionsList from "./SessionsList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Signed-in devices · FlipTally" };

export default async function SessionsPage() {
  const { user, session: current } = await requireUser();
  const sessions = await prisma.session.findMany({
    where: { userId: user.id, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
  });

  const rows = sessions
    .map((s) => ({
      id: s.id,
      device: deviceLabel(s.userAgent),
      ip: s.ip,
      signedInAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
      current: s.id === current.id,
    }))
    // This device first, then most recently used.
    .sort((a, b) => Number(b.current) - Number(a.current));

  return (
    <div className="px-5 pb-10 pt-6">
      <Link href="/me" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Me
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Signed-in devices</h1>
      <p className="mt-1 text-sm text-muted">
        Everywhere you&rsquo;re signed in to FlipTally. If you don&rsquo;t recognise one, sign it out and
        change your password.
      </p>
      <SessionsList initial={rows} />
    </div>
  );
}
