import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import TopBar from "@/components/TopBar";
import SalesList from "./SalesList";
import { toSaleDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  const { user } = await requireUser();
  const sales = await prisma.sale.findMany({ where: { userId: user.id }, orderBy: { dateSold: "desc" } });

  return (
    <div>
      <TopBar />
      <SalesList sales={sales.map((s) => toSaleDTO(s))} />
    </div>
  );
}
