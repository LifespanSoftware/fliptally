import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { toSaleDTO } from "@/lib/types";
import SaleForm from "../SaleForm";

export default async function EditSalePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requireUser();
  const { id } = await params;
  const sale = await prisma.sale.findFirst({ where: { id, userId: user.id } });
  if (!sale) notFound();

  return <SaleForm mode="edit" sale={toSaleDTO(sale, { includePhoto: true })} />;
}
