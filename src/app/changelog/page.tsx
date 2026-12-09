import Link from "next/link";
import { HMRC_SALES_THRESHOLD, HMRC_TAKINGS_THRESHOLD, TRADING_ALLOWANCE, MTD_THRESHOLD } from "@/lib/money";

import { readChangelog, type Inline } from "@/lib/changelog";
import { APP_VERSION } from "@/lib/version";

export const metadata = { title: "Changelog · FlipTally" };
// Built from CHANGELOG.md when the app is built, so the page and the file can't drift apart.
export const dynamic = "force-static";

export default function ChangelogPage() {
  const releases = readChangelog();
  return (
    <div className="min-h-screen bg-background px-5 pb-16 pt-6">
      <Link href="/me" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Back
      </Link>

      <div className="mt-4 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 17l5-5 4 4 8-8" />
            <path d="M15 8h5v5" />
          </svg>
        </span>
        <div>
          <h1 className="text-2xl font-bold">
            Flip<span className="text-brand">Tally</span> changelog
          </h1>
          <p className="text-sm text-muted">Designed by Lifespan Software</p>
        </div>
      </div>

      {releases.map((release, i) => (
        <section key={release.version} className={`${i === 0 ? "mt-6" : "mt-5"} rounded-2xl border border-border bg-surface p-5`}>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                release.version.toLowerCase() === "unreleased" ? "bg-accent-light text-accent" : "bg-brand-light text-brand-dark"
              }`}
            >
              {release.version.toLowerCase() === "unreleased" ? "Coming next" : `v${release.version}`}
            </span>
            {release.date && <span className="text-sm text-muted">{formatDate(release.date)}</span>}
            {release.version === APP_VERSION && <span className="text-xs font-semibold text-brand">You&rsquo;re on this version</span>}
          </div>
          {release.intro.map((p, j) => (
            <p key={j} className="mt-2 text-sm leading-relaxed text-muted">
              <Rich parts={p} />
            </p>
          ))}
          {release.groups
            // "Try it" lines are for checking a release, not for reading here.
            .filter((g) => g.title.toLowerCase() !== "try it" && g.items.length > 0)
            .map((g) => (
              <div key={g.title} className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{g.title}</p>
                <ul className="mt-2 space-y-2">
                  {g.items.map((item, j) => (
                    <li key={j} className="flex gap-2 text-sm leading-relaxed">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                      <span>
                        <Rich parts={item} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </section>
      ))}

      <section id="hmrc" className="mt-5 scroll-mt-6 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-bold">What the HMRC reporting check means</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Since 2024, UK digital platforms including Vinted, eBay and Depop must report
          sellers to HMRC who, in a calendar year, either make {HMRC_SALES_THRESHOLD} or
          more sales, or take £{HMRC_TAKINGS_THRESHOLD.toLocaleString()} or more in total
          payments. FlipTally tracks your progress towards both so there are no surprises.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          <strong className="text-foreground">Being reported doesn&rsquo;t itself mean you owe tax.</strong> It
          just means the platform shares your sales totals with HMRC, the same way a bank
          reports interest. Separately, everyone gets a £{TRADING_ALLOWANCE.toLocaleString()}{" "}
          tax-free trading allowance each tax year — if your resale takings (not clear-outs
          of your own belongings) stay under that, you usually don&rsquo;t need to declare
          anything. Making Tax Digital for Income Tax starts to apply from April 2027 for
          sole traders with gross income over £{MTD_THRESHOLD.toLocaleString()}.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          FlipTally gives general guidance based on published HMRC rules, not tax advice.
          For your specific situation, check{" "}
          <a href="https://www.gov.uk/guidance/selling-online-and-paying-taxes-income-tax" className="font-semibold text-brand">
            gov.uk
          </a>{" "}
          or speak to an accountant.
        </p>
      </section>

      <p className="mt-6 text-center text-xs text-muted">
        FlipTally · designed by Lifespan Software · not affiliated with Vinted, eBay, Depop or HMRC.
      </p>
    </div>
  );
}

function Rich({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => {
        switch (p.kind) {
          case "bold":
            return <strong key={i} className="font-semibold">{p.text}</strong>;
          case "italic":
            return <em key={i}>{p.text}</em>;
          case "code":
            return <code key={i} className="rounded bg-background px-1 font-mono text-[0.85em]">{p.text}</code>;
          case "link":
            return (
              <a key={i} href={p.href} target="_blank" rel="noreferrer" className="font-semibold text-brand">
                {p.text}
              </a>
            );
          default:
            return <span key={i}>{p.text}</span>;
        }
      })}
    </>
  );
}

function formatDate(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
