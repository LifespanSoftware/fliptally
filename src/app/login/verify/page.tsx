import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CHALLENGE_COOKIE, readChallenge } from "@/lib/twoStep";
import VerifyForm from "./VerifyForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Two-step sign-in · FlipTally" };

export default async function VerifyPage({ searchParams }: PageProps<"/login/verify">) {
  const store = await cookies();
  if (!(await readChallenge(store.get(CHALLENGE_COOKIE)?.value))) redirect("/login");
  const v = (await searchParams).next;
  const next = typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/";
  return <VerifyForm next={next} />;
}
