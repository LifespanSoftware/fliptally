import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { APP_VERSION } from "@/lib/version";
import { HMRC_SALES_THRESHOLD, HMRC_TAKINGS_THRESHOLD, TRADING_ALLOWANCE } from "@/lib/money";

// The public home page: what FlipTally is, for anyone who isn't signed in.
// Signed-out visitors to "/" are sent here (src/proxy.ts and src/app/page.tsx).
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "FlipTally · Know where you stand with HMRC",
  description:
    "Track your sales, costs and profit on Vinted, eBay, Depop and more, and see where you stand with HMRC's reporting thresholds before you reach them.",
};

const gbp = (n: number) => `£${n.toLocaleString("en-GB")}`;

const FEATURES = [
  {
    title: "HMRC reporting check",
    body: `Selling sites tell HMRC about anyone with ${HMRC_SALES_THRESHOLD} or more sales, or ${gbp(HMRC_TAKINGS_THRESHOLD)} or more taken, in a calendar year. FlipTally counts both and tells you when you're getting close.`,
    icon: <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm-3 10 2 2 4-4" />,
  },
  {
    title: "Profit on every sale",
    body: "What you sold it for, minus what you paid and the postage and fees. Worked out as you type, for each sale and for the year.",
    icon: <path d="M3 17l5-5 4 4 8-8M15 8h5v5" />,
  },
  {
    title: "Your tax year at a glance",
    body: `Resale takings and profit for the UK tax year (6 April to 5 April), against the ${gbp(TRADING_ALLOWANCE)} trading allowance, with clear-outs of your own things kept separate.`,
    icon: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6M9 17h6" />,
  },
  {
    title: "Exports and imports",
    body: "A PDF or CSV of the whole tax year for your records or an accountant, and CSV import to bring in sales from a spreadsheet.",
    icon: <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />,
  },
  {
    title: "Receipt photos",
    body: "Snap the receipt when you buy something to sell on. The photo is shrunk on your phone and kept with the sale.",
    icon: <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm8 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />,
  },
  {
    title: "Private, and yours",
    body: "Runs on your own server. Everyone has their own account and sees only their own sales, with optional two-step sign-in.",
    icon: <path d="M6 10V7a6 6 0 1 1 12 0v3M5 10h14v11H5V10Zm7 4v3" />,
  },
];

const SCREENS = [
  { src: "/screenshots/home.png", label: "Home", alt: "Home screen with the HMRC reporting check, profit this tax year and recent sales" },
  { src: "/screenshots/add-sale.png", label: "Add a sale", alt: "Add a sale form with profit worked out as you type" },
  { src: "/screenshots/sales.png", label: "Sales", alt: "Sales list with search and filters" },
  { src: "/screenshots/tax-year.png", label: "Tax year", alt: "Tax year summary against the trading allowance" },
];

const STEPS = [
  { title: "Add each sale", body: "Tap + after you sell something: what it was, where, what you got and what it cost you." },
  { title: "Resale or clear-out?", body: "Mark things you bought to sell on as Resale. Your own unwanted things are a Clear-out and usually aren't taxable." },
  { title: "Check where you stand", body: "Home shows how close you are to being reported; Tax year shows your profit against the allowance." },
];

export default function WelcomePage() {
  return (
    <div className="px-5 pb-10 pt-6">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 17l5-5 4 4 8-8" />
              <path d="M15 8h5v5" />
            </svg>
          </span>
          <span className="text-lg font-bold tracking-tight">
            Flip<span className="text-brand">Tally</span>
          </span>
        </span>
        <Link href="/login" className="rounded-full border border-border bg-surface px-4 py-1.5 text-sm font-semibold">
          Sign in
        </Link>
      </header>

      <section className="mt-10">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">For Vinted, eBay and Depop sellers</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight">
          Know where you stand with HMRC, before you reach the line.
        </h1>
        <p className="mt-3 text-base text-muted">
          FlipTally keeps track of what you sell, what it cost you and the profit you made, and shows how close you are to
          the point where selling sites report you to HMRC.
        </p>
        <div className="mt-6 flex gap-3">
          <Link href="/login" className="flex-1 rounded-xl bg-brand py-3 text-center font-semibold text-white">
            Sign in
          </Link>
          <a href="#how" className="flex-1 rounded-xl border border-border bg-surface py-3 text-center font-semibold">
            How it works
          </a>
        </div>
      </section>

      <section aria-label="Screenshots" className="-mx-5 mt-8 overflow-x-auto px-5 pb-2">
        <ul className="flex w-max gap-3">
          {SCREENS.map((s, i) => (
            <li key={s.src} className="w-40 shrink-0">
              <Image
                src={s.src}
                alt={s.alt}
                width={814}
                height={1766}
                sizes="160px"
                priority={i === 0}
                className="h-auto w-full rounded-2xl border border-border shadow-sm"
              />
              <p className="mt-1.5 text-center text-xs font-semibold text-muted">{s.label}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-brand-light p-5">
        <h2 className="text-lg font-bold text-brand-dark">Why it matters</h2>
        <p className="mt-2 text-sm leading-relaxed text-brand-dark">
          Since 2024, selling sites share details with HMRC of anyone who makes {HMRC_SALES_THRESHOLD} or more sales, or
          takes {gbp(HMRC_TAKINGS_THRESHOLD)} or more, in a calendar year. Being reported doesn&rsquo;t mean you owe tax.
          What counts is buying things to sell on: if those takings go over the {gbp(TRADING_ALLOWANCE)} trading allowance in
          a tax year, you usually need to tell HMRC. Selling your own unwanted things usually isn&rsquo;t taxable.
        </p>
        <Link href="/changelog#hmrc" className="mt-3 inline-block text-sm font-semibold text-brand-dark underline">
          How HMRC reporting works
        </Link>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold">What FlipTally does</h2>
        <ul className="mt-4 grid gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex gap-3 rounded-2xl border border-border bg-surface p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {f.icon}
                </svg>
              </span>
              <div>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-0.5 text-sm text-muted">{f.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section id="how" className="mt-8 scroll-mt-6">
        <h2 className="text-xl font-bold">How it works</h2>
        <ol className="mt-4 flex flex-col gap-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-0.5 text-sm text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-muted">
          Add FlipTally to your phone&rsquo;s home screen and it opens like an app.{" "}
          <Link href="/help" className="font-semibold text-brand">
            See every screen
          </Link>
          .
        </p>
      </section>

      <section className="mt-8 rounded-2xl border border-border bg-surface p-5 text-center">
        <h2 className="text-lg font-bold">Already have an account?</h2>
        <p className="mt-1 text-sm text-muted">Sign in to see your sales. No account? Ask whoever runs this FlipTally to add you.</p>
        <Link href="/login" className="mt-4 block rounded-xl bg-brand py-3 font-semibold text-white">
          Sign in
        </Link>
      </section>

      <footer className="mt-8 text-center text-xs leading-relaxed text-muted">
        <p>
          FlipTally gives general guidance, not tax advice, and isn&rsquo;t affiliated with Vinted, eBay, Depop or HMRC.
        </p>
        <p className="mt-2 flex justify-center gap-3 font-semibold">
          <Link href="/terms" className="text-brand">
            Terms
          </Link>
          <Link href="/changelog" className="text-brand">
            What&rsquo;s new
          </Link>
          <Link href="/help" className="text-brand">
            Help
          </Link>
        </p>
        <p className="mt-2">
          v{APP_VERSION} · designed by{" "}
          <a href="https://lifespansoftware.com" className="underline">
            Lifespan Software
          </a>
        </p>
      </footer>
    </div>
  );
}
