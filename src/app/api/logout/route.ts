import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { record, requestMeta } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, sessionIdFromCookie } from "@/lib/session";

export async function POST() {
  const store = await cookies();
  const sessionId = await sessionIdFromCookie(store.get(SESSION_COOKIE)?.value);
  if (sessionId) {
    const session = await prisma.session.findUnique({ where: { id: sessionId }, include: { user: true } });
    if (session) {
      await prisma.session.delete({ where: { id: sessionId } });
      await record({ user: session.user }, "auth.signout", { meta: requestMeta(await headers()) });
    }
  }
  store.delete(SESSION_COOKIE);
  return NextResponse.json({ ok: true });
}
