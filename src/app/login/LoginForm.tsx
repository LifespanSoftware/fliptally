"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthShell, ErrorText, SubmitButton } from "@/components/AuthShell";

export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Couldn't sign you in.");
        setSubmitting(false);
        return;
      }
      if (data.twoStep) {
        router.replace(`/login/verify?next=${encodeURIComponent(next)}`);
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
    <AuthShell subtitle="Sign in to continue">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          autoFocus
          required
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="input"
        />
        <input
          required
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="input"
        />
        <ErrorText error={error} />
        <SubmitButton submitting={submitting} label="Sign in" busyLabel="Signing in…" />
        <p className="mt-2 text-center text-xs text-muted">
          Forgotten your password? Ask your FlipTally admin to reset it.
        </p>
        <p className="text-center text-xs">
          <Link href="/welcome" className="font-semibold text-brand">
            What is FlipTally?
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
