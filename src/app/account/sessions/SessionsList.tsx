"use client";

import { useState } from "react";
import Link from "next/link";

type Row = {
  id: string;
  device: string;
  ip: string | null;
  signedInAt: string;
  lastSeenAt: string;
  current: boolean;
};

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 15) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)} hour${Math.round(mins / 60) === 1 ? "" : "s"} ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function SessionsList({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const others = rows.filter((r) => !r.current).length;

  async function act(key: string, url: string, method: string, after: (data: { signedOut?: number }) => void) {
    setError(null);
    setMessage(null);
    setBusy(key);
    try {
      const res = await fetch(url, { method });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      after(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-4">
      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-accent-light px-3 py-2 text-sm text-accent">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mb-3 rounded-xl bg-brand-light px-3 py-2 text-sm text-brand-dark">
          {message}
        </p>
      )}

      <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
        {rows.map((r, i) => (
          <li key={r.id} className={`flex items-start justify-between gap-3 p-4 ${i === rows.length - 1 ? "" : "border-b border-border"}`}>
            <div className="min-w-0">
              <p className="font-semibold">
                {r.device}
                {r.current && <span className="ml-2 rounded-full bg-brand-light px-2 py-0.5 text-xs font-bold text-brand-dark">This device</span>}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {r.current ? "Using FlipTally now" : `Last used ${when(r.lastSeenAt)}`}
                {r.ip && ` · ${r.ip}`}
              </p>
              <p className="text-xs text-muted">Signed in {new Date(r.signedInAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
            </div>
            {!r.current && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  act(r.id, `/api/account/sessions/${encodeURIComponent(r.id)}`, "DELETE", () => {
                    setRows((list) => list.filter((x) => x.id !== r.id));
                    setMessage(`${r.device} is signed out.`);
                  })
                }
                className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
              >
                {busy === r.id ? "Signing out…" : "Sign out"}
              </button>
            )}
          </li>
        ))}
      </ul>

      {others > 0 ? (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() =>
            act("others", "/api/account/sessions/sign-out-others", "POST", (data) => {
              setRows((list) => list.filter((x) => x.current));
              const n = data.signedOut ?? others;
              setMessage(`Signed out ${n} other device${n === 1 ? "" : "s"}.`);
            })
          }
          className="mt-4 w-full rounded-xl bg-brand-dark py-3 font-semibold text-white disabled:opacity-60"
        >
          {busy === "others" ? "Signing out…" : `Sign out other devices (${others})`}
        </button>
      ) : (
        <p className="mt-4 text-center text-sm text-muted">You&rsquo;re not signed in anywhere else.</p>
      )}

      <p className="mt-4 text-center text-xs text-muted">
        Changing your password also signs out your other devices.{" "}
        <Link href="/account/password" className="font-semibold text-brand">
          Change password
        </Link>
      </p>
    </div>
  );
}
