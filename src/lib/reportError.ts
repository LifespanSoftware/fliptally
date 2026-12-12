// Browser side of the error log: sends an error to /api/errors once per page load.
const sent = new Set<string>();

export function reportError(error: unknown, extra: { digest?: string } = {}) {
  if (typeof window === "undefined") return;
  const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Non-error thrown");
  const digest = extra.digest ?? (typeof error === "object" && error && "digest" in error ? String((error as { digest: unknown }).digest) : undefined);
  const message = `${e.name}: ${e.message}`;
  // ResizeObserver warnings are harmless browser noise.
  if (/ResizeObserver loop/.test(message)) return;
  const key = `${message}|${digest ?? ""}`;
  if (sent.has(key) || sent.size > 20) return;
  sent.add(key);
  const body = JSON.stringify({ message, stack: e.stack, digest, path: window.location.pathname + window.location.search });
  fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => null);
}
