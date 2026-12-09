import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { deviceLabel } from "@/lib/devices";

/** Signs out one of your own devices. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser({ allowPasswordChange: true });
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  if (id === auth.session.id) {
    return NextResponse.json({ error: "Use Sign out to sign out of this device." }, { status: 400 });
  }
  // userId in the lookup: you can only end your own sessions here.
  const session = await prisma.session.findFirst({ where: { id, userId: auth.user.id } });
  if (!session) return NextResponse.json({ error: "That device is already signed out." }, { status: 404 });

  await prisma.session.delete({ where: { id: session.id } });
  await record({ user: auth.user }, "auth.device_signed_out", {
    detail: `${deviceLabel(session.userAgent)}${session.ip ? `, ${session.ip}` : ""}`,
    meta: requestMeta(request.headers),
  });
  return NextResponse.json({ ok: true });
}
