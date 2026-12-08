"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell, ErrorText, SubmitButton } from "@/components/AuthShell";
import SignOutButton from "@/components/SignOutButton";

export default function PasswordForm({ forced }: { forced: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.newPassword !== form.confirm) {
      setError("The two new passwords don't match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Couldn't change your password.");
        setSubmitting(false);
        return;
      }
      router.replace(forced ? "/" : "/me?password=changed");
      router.refresh();
    } catch {
      setError("Couldn't reach FlipTally. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      subtitle={
        forced
          ? "You signed in with a temporary password. Choose your own to continue."
          : "Change your password. Your other devices will be signed out."
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input required autoFocus type="password" value={form.currentPassword} onChange={set("currentPassword")} placeholder={forced ? "Temporary password" : "Current password"} autoComplete="current-password" className="input" />
        <input required type="password" value={form.newPassword} onChange={set("newPassword")} placeholder="New password (10+ characters)" autoComplete="new-password" minLength={10} className="input" />
        <input required type="password" value={form.confirm} onChange={set("confirm")} placeholder="New password again" autoComplete="new-password" className="input" />
        <ErrorText error={error} />
        <SubmitButton submitting={submitting} label="Save new password" busyLabel="Saving…" />
        {forced ? (
          <SignOutButton className="mt-1 text-center text-sm font-semibold text-brand" />
        ) : (
          <Link href="/me" className="mt-1 text-center text-sm font-semibold text-brand">
            Cancel
          </Link>
        )}
      </form>
    </AuthShell>
  );
}
