import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { hashPassword, temporaryPassword } from "@/lib/password";
import { endSessionsForUser } from "@/lib/session";

/**
 * Gives the user a new temporary password (returned once, for the admin to pass on),
 * signs them out everywhere, and makes them choose their own at next sign-in.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const password = temporaryPassword();
  const user = await prisma.user
    .update({
      where: { id },
      data: { passwordHash: await hashPassword(password), mustChangePassword: true },
    })
    .catch(() => null);
  if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });

  await endSessionsForUser(user.id);
  await record({ user: auth.user }, "user.password_reset", {
    target: { type: "user", id: user.id, label: user.email },
    detail: "temporary password, signed out everywhere",
    meta: requestMeta(request.headers),
  });
  return NextResponse.json({ temporaryPassword: password });
}
