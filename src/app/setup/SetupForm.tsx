"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthShell, ErrorText, SubmitButton } from "@/components/AuthShell";

export default function SetupForm({ needsPasscode, existingSales }: { needsPasscode: boolean; existingSales: number }) {
  const router = useRouter();
  const [form, setForm] = useState({ passcode: "", name: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Couldn't finish setting up.");
        setSubmitting(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Couldn't reach FlipTally. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <AuthShell subtitle="Welcome! Create the admin account to get started.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {needsPasscode && (
          <>
            <input required type="password" value={form.passcode} onChange={set("passcode")} placeholder="Current passcode" className="input" />
            <p className="-mt-1 text-xs text-muted">
              This FlipTally still has a shared passcode (FLIPTALLY_PASSCODE). Enter it to prove it&rsquo;s yours.
            </p>
          </>
        )}
        <input required autoFocus={!needsPasscode} value={form.name} onChange={set("name")} placeholder="Your name" autoComplete="name" className="input" />
        <input required type="email" value={form.email} onChange={set("email")} placeholder="Email" autoComplete="username" className="input" />
        <input required type="password" value={form.password} onChange={set("password")} placeholder="Password (10+ characters)" autoComplete="new-password" minLength={10} className="input" />
        <input required type="password" value={form.confirm} onChange={set("confirm")} placeholder="Password again" autoComplete="new-password" className="input" />
        {existingSales > 0 && (
          <p className="text-xs text-muted">
            The {existingSales} sale{existingSales === 1 ? "" : "s"} already in FlipTally will belong to this account.
          </p>
        )}
        <ErrorText error={error} />
        <SubmitButton submitting={submitting} label="Create admin account" busyLabel="Setting up…" />
      </form>
    </AuthShell>
  );
}
