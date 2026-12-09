import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { userCount } from "@/lib/users";
import SetupForm from "./SetupForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up · FlipTally" };

export default async function SetupPage() {
  if ((await userCount()) > 0) redirect("/login");
  const existingSales = await prisma.sale.count({ where: { userId: null } });
  return <SetupForm needsPasscode={Boolean(process.env.FLIPTALLY_PASSCODE)} existingSales={existingSales} />;
}
