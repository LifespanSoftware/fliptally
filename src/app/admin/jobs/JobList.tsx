"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Job = {
  id: string;
  name: string;
  description: string;
  everyLabel: string;
  running: boolean;
  lastFinishedAt: string | null;
  lastResult: string | null;
  lastMessage: string | null;
  lastDurationMs: number | null;
  nextRunAt: string | null;
  overdue: boolean;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

export default function JobList({ initial }: { initial: Job[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: string; ok: boolean; text: string } | null>(null);

  async function runNow(job: Job) {
    setBusy(job.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/jobs/${job.id}/run`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      setNotice({ id: job.id, ok: res.ok, text: data.message ?? data.error ?? "Something went wrong." });
      router.refresh();
    } catch {
      setNotice({ id: job.id, ok: false, text: "Couldn't reach FlipTally." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className="mt-4 flex flex-col gap-3">
      {initial.map((job) => {
        const failed = job.lastResult === "failed";
        return (
          <li key={job.id} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">{job.name}</p>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  failed || job.overdue ? "bg-accent-light text-accent" : job.lastResult ? "bg-brand-light text-brand-dark" : "bg-background text-muted"
                }`}
              >
                {job.running ? "Running" : failed ? "Failed" : job.overdue ? "Overdue" : job.lastResult ? "OK" : "Not run yet"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">{job.description}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
              <dt className="text-muted">Runs</dt>
              <dd>{job.everyLabel}</dd>
              <dt className="text-muted">Last run</dt>
              <dd>
                {job.lastFinishedAt ? (
                  <>
                    {when(job.lastFinishedAt)}
                    {job.lastDurationMs !== null && ` · ${job.lastDurationMs < 1000 ? `${job.lastDurationMs} ms` : `${(job.lastDurationMs / 1000).toFixed(1)} s`}`}
                  </>
                ) : (
                  "Never"
                )}
              </dd>
              {job.lastMessage && (
                <>
                  <dt className="text-muted">Result</dt>
                  <dd className={`break-words ${failed ? "text-accent" : ""}`}>{job.lastMessage}</dd>
                </>
              )}
              <dt className="text-muted">Next run</dt>
              <dd className={job.overdue ? "font-semibold text-accent" : ""}>
                {job.nextRunAt ? when(job.nextRunAt) : "Within a minute of start-up"}
                {job.overdue && " (late: is the scheduler running?)"}
              </dd>
            </dl>
            {notice?.id === job.id && (
              <p role="status" className={`mt-2 rounded-lg px-3 py-1.5 text-xs ${notice.ok ? "bg-brand-light text-brand-dark" : "bg-accent-light text-accent"}`}>
                {notice.text}
              </p>
            )}
            <button
              type="button"
              disabled={busy !== null || job.running}
              onClick={() => runNow(job)}
              className="mt-3 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
            >
              {busy === job.id ? "Running…" : "Run now"}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
