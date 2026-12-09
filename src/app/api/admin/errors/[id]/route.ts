import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";

/** Resolve or reopen an error group: { resolved: true | false }. id "all" resolves every open one. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const resolved = Boolean(body.resolved);
  const meta = requestMeta(request.headers);

  if (id === "all") {
    if (!resolved) return NextResponse.json({ error: "Reopen errors one at a time." }, { status: 400 });
    const { count } = await prisma.errorGroup.updateMany({
      where: { resolvedAt: null },
      data: { resolvedAt: new Date(), resolvedBy: auth.user.email },
    });
    if (count) await record({ user: auth.user }, "error.resolved", { detail: `all ${count} open errors`, meta });
    return NextResponse.json({ ok: true, count });
  }

  if (!(await prisma.errorGroup.findUnique({ where: { id }, select: { id: true } }))) {
    return NextResponse.json({ error: "Error not found." }, { status: 404 });
  }
  const group = await prisma.errorGroup.update({
    where: { id },
    data: resolved ? { resolvedAt: new Date(), resolvedBy: auth.user.email } : { resolvedAt: null, resolvedBy: null },
  });
  await record({ user: auth.user }, resolved ? "error.resolved" : "error.reopened", {
    target: { type: "error", id: group.id, label: group.message.slice(0, 120) },
    meta,
  });
  return NextResponse.json({ ok: true });
}
