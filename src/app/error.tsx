"use client";

import { useEffect } from "react";
import Link from "next/link";
import { reportError } from "@/lib/reportError";

// Shown when a page fails to load. The error goes to the admin error log; the
// person gets a plain message and a way to try again.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest: unknown }).digest) : null;

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">
        FlipTally couldn&rsquo;t show this page. It&rsquo;s been noted for your admin. Your sales are safe.
      </p>
      <div className="mt-5 flex gap-2">
        <button onClick={() => retry()} className="rounded-xl bg-brand-dark px-5 py-3 font-semibold text-white">
          Try again
        </button>
        <Link href="/" className="rounded-xl border border-border bg-surface px-5 py-3 font-semibold">
          Home
        </Link>
      </div>
      {digest && <p className="mt-4 font-mono text-xs text-muted">Reference: {digest}</p>}
    </div>
  );
}
