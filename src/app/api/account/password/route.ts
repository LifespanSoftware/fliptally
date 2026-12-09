import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/password";
import { endSessionsForUser } from "@/lib/session";

export async function POST(request: NextRequest) {
  const auth = await apiUser({ allowPasswordChange: true });
  if (auth instanceof NextResponse) return auth;
  const { user, session } = auth;

  const body = await request.json().catch(() => ({}));
  const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const next = typeof body.newPassword === "string" ? body.newPassword : "";

  if (!(await verifyPassword(current, user.passwordHash))) {
    await record({ user }, "auth.signin_failed", {
      detail: "wrong current password when changing password",
      meta: requestMeta(request.headers),
    });
    return NextResponse.json({ error: "Your current password isn't right." }, { status: 400 });
  }
  const problem = passwordProblem(next);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  if (next === current) {
    return NextResponse.json({ error: "Choose a password different from the current one." }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false },
  });
  // Keep this device signed in; sign out everywhere else.
  await endSessionsForUser(user.id, session.id);
  await record({ user }, "account.password_changed", {
    detail: user.mustChangePassword ? "replaced a temporary password" : null,
    meta: requestMeta(request.headers),
  });
  return NextResponse.json({ ok: true });
}
