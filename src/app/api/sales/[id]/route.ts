import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { logError } from "@/lib/errors";
import { record, requestMeta } from "@/lib/audit";
import { parseSaleInput, ValidationError } from "@/lib/validation";

type Params = Promise<{ id: string }>;

// Every lookup includes userId, so one user can never read or change another's sale.

export async function GET(_request: NextRequest, { params }: { params: Params }) {
  const auth = await apiUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const sale = await prisma.sale.findFirst({ where: { id, userId: auth.user.id } });
  if (!sale) return NextResponse.json({ error: "Sale not found." }, { status: 404 });
  return NextResponse.json({ sale });
}

export async function PATCH(request: NextRequest, { params }: { params: Params }) {
  const auth = await apiUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const body = await request.json();
    const input = parseSaleInput(body);
    const { count } = await prisma.sale.updateMany({ where: { id, userId: auth.user.id }, data: input });
    if (count === 0) return NextResponse.json({ error: "Sale not found." }, { status: 404 });
    await record({ user: auth.user }, "sale.updated", { target: { type: "sale", id }, meta: requestMeta(request.headers) });
    const sale = await prisma.sale.findUnique({ where: { id } });
    return NextResponse.json({ sale: sale && { ...sale, photoUrl: undefined, hasPhoto: Boolean(sale.photoUrl) } });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    await logError(err, { path: request.nextUrl.pathname });
    return NextResponse.json({ error: "Something went wrong updating that sale." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Params }) {
  const auth = await apiUser();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const { count } = await prisma.sale.deleteMany({ where: { id, userId: auth.user.id } });
  if (count > 0) {
    await record({ user: auth.user }, "sale.deleted", { target: { type: "sale", id }, meta: requestMeta(request.headers) });
  }
  return NextResponse.json({ ok: true });
}
