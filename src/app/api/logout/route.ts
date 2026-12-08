import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, sessionIdFromCookie } from "@/lib/session";

export async function POST() {
  const store = await cookies();
  const sessionId = await sessionIdFromCookie(store.get(SESSION_COOKIE)?.value);
  if (sessionId) await prisma.session.deleteMany({ where: { id: sessionId } });
  store.delete(SESSION_COOKIE);
  return NextResponse.json({ ok: true });
}
