import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { recoveryCodesLeft } from "@/lib/twoStep";
import TwoStepSettings from "./TwoStepSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Two-step sign-in · FlipTally" };

export default async function TwoStepPage() {
  const { user } = await requireUser();
  const on = Boolean(user.totpSecret);

  return (
    <div className="px-5 pb-10 pt-6">
      <Link href="/me" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Me
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Two-step sign-in</h1>
      <p className="mt-1 text-sm text-muted">
        After your password, FlipTally asks for a 6-digit code from an authenticator app on your phone
        (such as Google Authenticator, Microsoft Authenticator, 1Password or your phone&rsquo;s built-in
        passwords app). Someone who learns your password still can&rsquo;t get in.
      </p>
      <TwoStepSettings
        initiallyOn={on}
        enabledAt={user.totpEnabledAt?.toISOString() ?? null}
        codesLeft={on ? await recoveryCodesLeft(user.id) : 0}
      />
    </div>
  );
}
