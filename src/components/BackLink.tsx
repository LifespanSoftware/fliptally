"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * "Back" for pages anyone can open (help, changelog, terms): goes back to wherever
 * the person came from, the Me page or the welcome page, and falls back to `href`
 * when the page was opened directly.
 */
export default function BackLink({ href = "/" }: { href?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      onClick={(e) => {
        if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) {
          e.preventDefault();
          router.back();
        }
      }}
      className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m15 18-6-6 6-6" />
      </svg>
      Back
    </Link>
  );
}
