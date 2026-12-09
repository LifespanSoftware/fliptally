"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Group = {
  id: string;
  source: string;
  message: string;
  stack: string | null;
  path: string | null;
  digest: string | null;
  userAgent: string | null;
  count: number;
  firstSeen: string;
  lastSeen: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  reopenCount: number;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

export default function ErrorList({ initial, resolvedView }: { initial: Group[]; resolvedView: boolean }) {
  const router = useRouter();
  const [groups, setGroups] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function patch(id: string, resolved: boolean) {
    setError(null);
    setBusy(id);
    try {
      const res = await fetch(`/api/admin/errors/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setGroups((list) => (id === "all" ? [] : list.filter((g) => g.id !== id)));
      router.refresh(); // update the tab counts
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  if (groups.length === 0) {
    return (
      <p className="mt-4 rounded-2xl border border-border bg-surface p-4 text-center text-sm text-muted">
        {resolvedView ? "No resolved errors." : "No open errors. 🎉"}
      </p>
    );
  }

  return (
    <div className="mt-4">
      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-accent-light px-3 py-2 text-sm text-accent">
          {error}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {groups.map((g) => (
          <li key={g.id} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 break-words font-mono text-sm font-semibold">{g.message}</p>
              <span className="shrink-0 rounded-full bg-accent-light px-2.5 py-0.5 text-xs font-bold text-accent">×{g.count}</span>
            </div>
            <p className="mt-1 text-xs text-muted">
              {g.source === "browser" ? "Browser" : "Server"}
              {g.path && <> · <span className="font-mono">{g.path}</span></>}
            </p>
            <p className="text-xs text-muted">
              First {when(g.firstSeen)} · last {when(g.lastSeen)}
              {g.reopenCount > 0 && <span className="font-semibold text-accent"> · came back {g.reopenCount}×</span>}
            </p>
            {g.resolvedAt && (
              <p className="text-xs text-muted">
                Resolved {when(g.resolvedAt)}
                {g.resolvedBy && ` by ${g.resolvedBy}`}
              </p>
            )}
            {(g.stack || g.digest || g.userAgent) && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-semibold text-brand">Details</summary>
                {g.digest && <p className="mt-2 font-mono text-[11px] text-muted">Digest: {g.digest}</p>}
                {g.userAgent && <p className="mt-1 break-words font-mono text-[11px] text-muted">{g.userAgent}</p>}
                {g.stack && (
                  <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-background p-2 font-mono text-[11px] leading-snug">
                    {g.stack}
                  </pre>
                )}
              </details>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => patch(g.id, !g.resolvedAt)}
              className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
            >
              {busy === g.id ? "Saving…" : g.resolvedAt ? "Reopen" : "Resolve"}
            </button>
          </li>
        ))}
      </ul>
      {!resolvedView && groups.length > 1 && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => confirm(`Resolve all ${groups.length} open errors?`) && patch("all", true)}
          className="mt-4 w-full rounded-xl border border-border bg-surface py-3 font-semibold disabled:opacity-60"
        >
          Resolve all
        </button>
      )}
    </div>
  );
}
