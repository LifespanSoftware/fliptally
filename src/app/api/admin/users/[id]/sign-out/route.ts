import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";

/** An admin signs a user out on every device (their account stays as it is). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (id === auth.user.id) {
    return NextResponse.json(
      { error: "To sign out your own other devices, use Me → Signed-in devices." },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });

  const { count } = await prisma.session.deleteMany({ where: { userId: id } });
  await record({ user: auth.user }, "user.signed_out", {
    target: { type: "user", id: user.id, label: user.email },
    detail: `${count} device${count === 1 ? "" : "s"}`,
    meta: requestMeta(request.headers),
  });
  return NextResponse.json({ ok: true, signedOut: count });
}
