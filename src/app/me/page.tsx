import Link from "next/link";
import TopBar from "@/components/TopBar";
import SignOutButton from "@/components/SignOutButton";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function MePage({ searchParams }: PageProps<"/me">) {
  const { user } = await requireUser();
  const passwordChanged = (await searchParams).password === "changed";
  const initials = user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "FT";

  return (
    <div>
      <TopBar title="Me" />

      <div className="px-5">
        <section className="mt-2 rounded-2xl border border-border bg-surface p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-light text-lg font-bold text-brand-dark">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name}</p>
              <p className="truncate text-sm text-muted">{user.email}</p>
              <p className="text-xs text-muted">
                {user.role === "ADMIN" ? "Admin" : "User"} · V0.0 beta · self-hosted
              </p>
            </div>
          </div>
        </section>

        {passwordChanged && (
          <p role="status" className="mt-3 rounded-xl bg-brand-light px-3 py-2 text-sm text-brand-dark">
            Password changed. Your other devices have been signed out.
          </p>
        )}

        <nav className="mt-4 overflow-hidden rounded-2xl border border-border bg-surface">
          {user.role === "ADMIN" && (
            <>
              <MenuLink href="/admin/users" label="Admin · Users" />
              <MenuLink href="/admin/audit" label="Admin · Audit log" />
            </>
          )}
          <MenuLink href="/account/two-step" label={`Two-step sign-in · ${user.totpSecret ? "On" : "Off"}`} />
          <MenuLink href="/account/sessions" label="Signed-in devices" />
          <MenuLink href="/account/password" label="Change password" />
          <SignOutButton className="flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-accent" />
        </nav>

        <nav className="mt-4 overflow-hidden rounded-2xl border border-border bg-surface">
          <MenuLink href="/help" label="Help · How FlipTally works" />
          <MenuLink href="/api/sales/export" label="Export all sales (CSV)" download />
          <MenuLink href="/changelog" label="What's new · Changelog" />
          <MenuLink href="/changelog#hmrc" label="How HMRC reporting works" />
          <MenuLink href="https://www.gov.uk/guidance/selling-online-and-paying-taxes-income-tax" label="HMRC guidance (gov.uk)" external />
          <MenuLink href="/terms" label="Terms of use & licence" last />
        </nav>

        <section className="mt-4 rounded-2xl border border-border bg-surface p-4 text-sm leading-relaxed text-muted">
          <p className="font-semibold text-foreground">About FlipTally</p>
          <p className="mt-1">
            FlipTally keeps every sale in one simple list, works out your profit, and tells you in
            plain English where you stand with HMRC. It gives general guidance, not tax advice, and
            isn&rsquo;t affiliated with Vinted, eBay, Depop or HMRC.
          </p>
          <p className="mt-3">
            Designed by{" "}
            <a href="https://lifespansoftware.com" className="font-semibold text-brand">
              Lifespan Software
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}

function MenuLink({
  href,
  label,
  download,
  external,
  last,
}: {
  href: string;
  label: string;
  download?: boolean;
  external?: boolean;
  last?: boolean;
}) {
  const className = `flex items-center justify-between px-4 py-3.5 text-sm font-medium ${
    last ? "" : "border-b border-border"
  }`;

  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {label}
        <ChevronIcon />
      </a>
    );
  }

  if (download) {
    return (
      <a href={href} download className={className}>
        {label}
        <ChevronIcon />
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {label}
      <ChevronIcon />
    </Link>
  );
}

function ChevronIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
