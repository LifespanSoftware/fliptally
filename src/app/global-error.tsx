"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/reportError";

// Last resort when even the main layout fails. It replaces the whole page, so it
// can't rely on the app's stylesheet: inline styles only.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f2f1e9", color: "#1b2420" }}>
        <title>Something went wrong · FlipTally</title>
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 20 }}>Something went wrong</h1>
          <p style={{ color: "#6b7570", fontSize: 14 }}>FlipTally couldn&rsquo;t load. It&rsquo;s been noted for your admin.</p>
          <button
            onClick={() => retry()}
            style={{ marginTop: 16, padding: "12px 20px", borderRadius: 12, border: 0, background: "#0f4d43", color: "#fff", fontWeight: 600 }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
