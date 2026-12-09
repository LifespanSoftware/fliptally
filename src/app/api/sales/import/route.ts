import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { parseSalesCsv } from "@/lib/csv";

export async function POST(request: NextRequest) {
  const auth = await apiUser();
  if (auth instanceof NextResponse) return auth;
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Attach a CSV file to import." }, { status: 400 });
  }

  const text = await file.text();
  const { rows, errors } = parseSalesCsv(text);

  if (rows.length > 0) {
    await prisma.sale.createMany({ data: rows.map((row) => ({ ...row, userId: auth.user.id })) });
  }

  await record({ user: auth.user }, "sales.imported", {
    detail: `${rows.length} imported, ${errors.length} row(s) skipped`,
    meta: requestMeta(request.headers),
  });

  return NextResponse.json({ imported: rows.length, errors });
}
