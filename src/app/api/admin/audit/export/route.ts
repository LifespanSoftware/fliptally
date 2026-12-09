import { NextRequest, NextResponse } from "next/server";
import { stringify } from "csv-stringify/sync";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { actionLabel, auditWhere, record, requestMeta } from "@/lib/audit";

const MAX_ROWS = 50_000;

// Emails in failed sign-ins are typed by anyone, so stop a spreadsheet from
// running a value like "=HYPERLINK(...)" as a formula.
function cell(value: string | null | undefined) {
  const v = value ?? "";
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

/** The audit log as CSV, with the same search and filter as the admin page. */
export async function GET(request: NextRequest) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;

  const sp = request.nextUrl.searchParams;
  const filter = { q: sp.get("q") ?? "", group: sp.get("group") ?? "" };
  const events = await prisma.auditEvent.findMany({
    where: auditWhere(filter),
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS,
  });

  const csv = stringify([
    ["When (UTC)", "Action", "Description", "Actor type", "Actor", "Target", "Detail", "IP", "Device"],
    ...events.map((e) => [
      e.createdAt.toISOString(),
      e.action,
      actionLabel(e.action),
      e.actorType,
      cell(e.actorEmail),
      cell(e.targetLabel ?? e.targetId),
      cell(e.detail),
      cell(e.ip),
      cell(e.userAgent),
    ]),
  ]);

  const described = [filter.q && `search "${filter.q}"`, filter.group && `filter ${filter.group}`].filter(Boolean).join(", ");
  await record({ user: auth.user }, "audit.exported", {
    detail: `${events.length} entr${events.length === 1 ? "y" : "ies"}${described ? `, ${described}` : ""}`,
    meta: requestMeta(request.headers),
  });

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fliptally-audit-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
