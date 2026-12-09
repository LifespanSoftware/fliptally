import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { hashPassword, temporaryPassword } from "@/lib/password";
import { emailProblem, isRole, normaliseEmail, publicUser } from "@/lib/users";

export async function GET() {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json({ users: users.map(publicUser) });
}

/** Adds a user with a temporary password, shown once, that must be changed at first sign-in. */
export async function POST(request: NextRequest) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().slice(0, 100);
  const email = normaliseEmail(body.email);
  const role = body.role ?? "USER";

  if (!name) return NextResponse.json({ error: "Enter a name." }, { status: 400 });
  const problem = emailProblem(email);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  if (!isRole(role)) return NextResponse.json({ error: "Choose a role." }, { status: 400 });

  const password = temporaryPassword();
  try {
    const user = await prisma.user.create({
      data: { name, email, role, passwordHash: await hashPassword(password), mustChangePassword: true },
    });
    await record({ user: auth.user }, "user.created", {
      target: { type: "user", id: user.id, label: user.email },
      detail: `${role === "ADMIN" ? "Admin" : "User"}, temporary password`,
      meta: requestMeta(request.headers),
    });
    return NextResponse.json({ user: publicUser(user), temporaryPassword: password }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: "There's already an account with that email." }, { status: 409 });
    }
    throw err;
  }
}
