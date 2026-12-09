import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { logError } from "@/lib/errors";
import { record, requestMeta } from "@/lib/audit";
import { parseSaleInput, ValidationError } from "@/lib/validation";

export async function GET() {
  const auth = await apiUser();
  if (auth instanceof NextResponse) return auth;
  const sales = await prisma.sale.findMany({ where: { userId: auth.user.id }, orderBy: { dateSold: "desc" } });
  // Photos can be large: fetch one with GET /api/sales/[id].
  return NextResponse.json({ sales: sales.map(({ photoUrl, ...s }) => ({ ...s, hasPhoto: Boolean(photoUrl) })) });
}

export async function POST(request: NextRequest) {
  const auth = await apiUser();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json();
    const input = parseSaleInput(body);
    const sale = await prisma.sale.create({ data: { ...input, userId: auth.user.id } });
    await record({ user: auth.user }, "sale.created", { target: { type: "sale", id: sale.id }, meta: requestMeta(request.headers) });
    return NextResponse.json({ sale: { ...sale, photoUrl: undefined, hasPhoto: Boolean(sale.photoUrl) } }, { status: 201 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    await logError(err, { path: request.nextUrl.pathname });
    return NextResponse.json({ error: "Something went wrong saving that sale." }, { status: 500 });
  }
}
