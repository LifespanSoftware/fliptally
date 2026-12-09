import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { clearTwoStep } from "@/lib/twoStep";

/**
 * For someone who lost their phone and their recovery codes: turns their two-step
 * sign-in off so they can sign in with just their password and set it up again.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (id === auth.user.id) {
    return NextResponse.json({ error: "Manage your own two-step sign-in from Me → Two-step sign-in." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });
  if (!user.totpSecret) return NextResponse.json({ error: "Two-step sign-in is already off for them." }, { status: 400 });

  await clearTwoStep(user.id);
  await record({ user: auth.user }, "user.two_step_reset", {
    target: { type: "user", id: user.id, label: user.email },
    meta: requestMeta(request.headers),
  });
  return NextResponse.json({ ok: true });
}
