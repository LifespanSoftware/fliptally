"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignOutButton({ className, label = "Sign out" }: { className?: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/logout", { method: "POST" }).catch(() => null);
        router.replace("/login");
        router.refresh();
      }}
    >
      {busy ? "Signing out…" : label}
    </button>
  );
}
