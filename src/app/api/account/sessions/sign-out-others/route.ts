import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";

/** Signs out every device except this one. */
export async function POST(request: NextRequest) {
  const auth = await apiUser({ allowPasswordChange: true });
  if (auth instanceof NextResponse) return auth;

  const { count } = await prisma.session.deleteMany({
    where: { userId: auth.user.id, id: { not: auth.session.id } },
  });
  if (count > 0) {
    await record({ user: auth.user }, "auth.signout_others", {
      detail: `${count} other device${count === 1 ? "" : "s"}`,
      meta: requestMeta(request.headers),
    });
  }
  return NextResponse.json({ ok: true, signedOut: count });
}
