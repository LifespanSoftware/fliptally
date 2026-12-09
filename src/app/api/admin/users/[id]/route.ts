import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { describeChanges, record, requestMeta } from "@/lib/audit";
import { endSessionsForUser } from "@/lib/session";
import {
  assertKeepsAnAdmin,
  emailProblem,
  isRole,
  normaliseEmail,
  publicUser,
  UserRuleError,
} from "@/lib/users";

type Params = Promise<{ id: string }>;

/** Edit name, email and role, or block/unblock. Blocking signs the user out everywhere. */
export async function PATCH(request: NextRequest, { params }: { params: Params }) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = await request.json().catch(() => ({}));

  const data: Prisma.UserUpdateInput = {};
  if (body.name !== undefined) {
    const name = String(body.name).trim().slice(0, 100);
    if (!name) return NextResponse.json({ error: "Enter a name." }, { status: 400 });
    data.name = name;
  }
  if (body.email !== undefined) {
    const email = normaliseEmail(body.email);
    const problem = emailProblem(email);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    data.email = email;
  }
  if (body.role !== undefined) {
    if (!isRole(body.role)) return NextResponse.json({ error: "Choose a role." }, { status: 400 });
    data.role = body.role;
  }
  if (body.blocked !== undefined) {
    data.blocked = Boolean(body.blocked);
    if (data.blocked && id === auth.user.id) {
      return NextResponse.json({ error: "You can't block yourself." }, { status: 400 });
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.user.findUnique({ where: { id } });
      if (!before) return null;
      await assertKeepsAnAdmin(tx, before, {
        role: (data.role as string | undefined) ?? before.role,
        blocked: (data.blocked as boolean | undefined) ?? before.blocked,
      });
      return { before, user: await tx.user.update({ where: { id }, data }) };
    });
    if (!result) return NextResponse.json({ error: "User not found." }, { status: 404 });
    const { before, user } = result;
    if (user.blocked) await endSessionsForUser(user.id);

    const meta = requestMeta(request.headers);
    const target = { type: "user", id: user.id, label: user.email };
    const changes = describeChanges(before, user, { name: "name", email: "email", role: "role" }, (key, v) =>
      key === "role" ? (v === "ADMIN" ? "Admin" : "User") : String(v)
    );
    if (changes) await record({ user: auth.user }, "user.updated", { target, detail: changes, meta });
    if (before.blocked !== user.blocked) {
      await record({ user: auth.user }, user.blocked ? "user.blocked" : "user.unblocked", { target, meta });
    }
    return NextResponse.json({ user: publicUser(user) });
  } catch (err) {
    if (err instanceof UserRuleError) return NextResponse.json({ error: err.message }, { status: 400 });
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: "There's already an account with that email." }, { status: 409 });
    }
    throw err;
  }
}

/** Deletes the user and, with them, their sales and sessions. */
export async function DELETE(request: NextRequest, { params }: { params: Params }) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  if (id === auth.user.id) {
    return NextResponse.json({ error: "You can't delete your own account." }, { status: 400 });
  }

  try {
    const deleted = await prisma.$transaction(async (tx) => {
      const before = await tx.user.findUnique({ where: { id } });
      if (!before) return null;
      await assertKeepsAnAdmin(tx, before, null);
      const sales = await tx.sale.count({ where: { userId: id } });
      await tx.user.delete({ where: { id } });
      return { ...before, sales };
    });
    if (!deleted) return NextResponse.json({ error: "User not found." }, { status: 404 });
    await record({ user: auth.user }, "user.deleted", {
      target: { type: "user", id: deleted.id, label: deleted.email },
      detail: `${deleted.name}, ${deleted.sales} sale(s) deleted with the account`,
      meta: requestMeta(request.headers),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof UserRuleError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
