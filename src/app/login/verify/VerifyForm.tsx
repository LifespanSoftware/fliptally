"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell, ErrorText, SubmitButton } from "@/components/AuthShell";

export default function VerifyForm({ next }: { next: string }) {
  const router = useRouter();
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.restart) {
          router.replace(`/login?next=${encodeURIComponent(next)}`);
          return;
        }
        setError(data.error ?? "Couldn't check that code.");
        setSubmitting(false);
        return;
      }
      router.replace(data.mustChangePassword ? "/account/password" : next);
      router.refresh();
    } catch {
      setError("Couldn't reach FlipTally. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      subtitle={
        useRecovery
          ? "Enter one of the recovery codes you saved. Each code works once."
          : "Enter the 6-digit code from your authenticator app."
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {useRecovery ? (
          <input
            key="recovery"
            autoFocus
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="xxxxx-xxxxx"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="input text-center font-mono text-lg tracking-wider"
          />
        ) : (
          <input
            key="totp"
            autoFocus
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            className="input text-center font-mono text-2xl tracking-[0.4em]"
          />
        )}
        <ErrorText error={error} />
        <SubmitButton submitting={submitting} label="Sign in" busyLabel="Checking…" />
        <button
          type="button"
          onClick={() => {
            setUseRecovery((v) => !v);
            setCode("");
            setError(null);
          }}
          className="mt-1 text-center text-sm font-semibold text-brand"
        >
          {useRecovery ? "Use the authenticator app instead" : "Lost your phone? Use a recovery code"}
        </button>
        <p className="text-center text-xs text-muted">
          No codes left? Ask your FlipTally admin to reset two-step sign-in.{" "}
          <Link href="/login" className="font-semibold text-brand">
            Start again
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
