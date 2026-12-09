import Link from "next/link";

const TABS = [
  { href: "/admin", label: "Status" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/errors", label: "Errors" },
  { href: "/admin/jobs", label: "Jobs" },
  { href: "/admin/audit", label: "Audit log" },
] as const;

/** Back link, title and tabs shared by the admin pages. */
export default function AdminHeader({ current, title, intro }: { current: string; title: string; intro: string }) {
  return (
    <>
      <Link href="/me" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Me
      </Link>
      <nav className="mt-3 flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1 text-sm font-semibold">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.href === current ? "page" : undefined}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-center ${tab.href === current ? "bg-brand-light text-brand-dark" : "text-muted"}`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <h1 className="mt-4 text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-muted">{intro}</p>
    </>
  );
}
