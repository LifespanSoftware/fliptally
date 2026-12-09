import BrandMark from "./BrandMarkIcon";

/** Centred layout shared by the sign-in, first-run setup and change-password screens. */
export function AuthShell({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 py-10">
      <BrandMark />
      <h1 className="mt-4 text-xl font-bold">
        Flip<span className="text-brand">Tally</span>
      </h1>
      <p className="mt-1 text-center text-sm text-muted">{subtitle}</p>
      <div className="mt-6 w-full max-w-xs">{children}</div>
    </div>
  );
}

export function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-center text-sm text-accent">
      {error}
    </p>
  );
}

export function SubmitButton({ submitting, label, busyLabel }: { submitting: boolean; label: string; busyLabel: string }) {
  return (
    <button
      type="submit"
      disabled={submitting}
      className="mt-1 w-full rounded-xl bg-brand-dark py-3.5 font-semibold text-white disabled:opacity-60"
    >
      {submitting ? busyLabel : label}
    </button>
  );
}
