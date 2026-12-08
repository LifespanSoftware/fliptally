import { redirect } from "next/navigation";
import { userCount } from "@/lib/users";
import { getCurrent } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if ((await userCount()) === 0) redirect("/setup");
  const next = safeNext((await searchParams).next);
  if (await getCurrent()) redirect(next);
  return <LoginForm next={next} />;
}

/** Only follow same-site paths after sign-in, never another site. */
function safeNext(value: string | string[] | undefined): string {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/";
}
