import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { hashPassword, temporaryPassword } from "@/lib/password";
import { endSessionsForUser } from "@/lib/session";

/**
 * Gives the user a new temporary password (returned once, for the admin to pass on),
 * signs them out everywhere, and makes them choose their own at next sign-in.
 */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
  console.info(`[admin] ${auth.user.email} reset the password for ${user.email}`);
  return NextResponse.json({ temporaryPassword: password });
}
