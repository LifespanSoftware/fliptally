"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Setup = { uri: string; qr: string; key: string };
type Stage =
  | { name: "off" }
  | { name: "password"; then: "start" | "codes" | "disable" }
  | { name: "scan"; setup: Setup }
  | { name: "codes"; codes: string[]; justTurnedOn: boolean }
  | { name: "on" };

async function post(body: Record<string, string>) {
  const res = await fetch("/api/account/two-step", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data;
}

export default function TwoStepSettings({
  initiallyOn,
  enabledAt,
  codesLeft,
}: {
  initiallyOn: boolean;
  enabledAt: string | null;
  codesLeft: number;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>(initiallyOn ? { name: "on" } : { name: "off" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function askPassword(then: "start" | "codes" | "disable") {
    setPassword("");
    setError(null);
    setStage({ name: "password", then });
  }

  const errorBox = error && (
    <p role="alert" className="rounded-xl bg-accent-light px-3 py-2 text-sm text-accent">
      {error}
    </p>
  );
  const primary = "w-full rounded-xl bg-brand-dark py-3 font-semibold text-white disabled:opacity-60";
  const secondary = "w-full rounded-xl border border-border bg-surface py-3 font-semibold disabled:opacity-60";

  if (stage.name === "off") {
    return (
      <div className="mt-5 flex flex-col gap-3">
        <StatusCard on={false} />
        <button className={primary} onClick={() => askPassword("start")}>
          Turn on two-step sign-in
        </button>
      </div>
    );
  }

  if (stage.name === "password") {
    const labels = {
      start: ["Confirm it's you to start setting up.", "Continue"],
      codes: ["Confirm it's you to make new recovery codes. Your old ones will stop working.", "Make new codes"],
      disable: ["Confirm it's you to turn two-step sign-in off. Signing in will need only your password.", "Turn off"],
    }[stage.then];
    return (
      <form
        className="mt-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const data = await post({ action: stage.then, password });
            if (stage.then === "start") setStage({ name: "scan", setup: data });
            else if (stage.then === "codes") setStage({ name: "codes", codes: data.recoveryCodes, justTurnedOn: false });
            else {
              setStage({ name: "off" });
              router.refresh();
            }
          });
        }}
      >
        <p className="text-sm">{labels[0]}</p>
        <input autoFocus required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" className="input" />
        {errorBox}
        <button type="submit" disabled={busy} className={stage.then === "disable" ? `${primary} bg-accent` : primary}>
          {busy ? "Checking…" : labels[1]}
        </button>
        <button type="button" className={secondary} onClick={() => setStage(initiallyOn || stage.then !== "start" ? { name: "on" } : { name: "off" })}>
          Cancel
        </button>
      </form>
    );
  }

  if (stage.name === "scan") {
    const { setup } = stage;
    return (
      <form
        className="mt-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const data = await post({ action: "confirm", code });
            setStage({ name: "codes", codes: data.recoveryCodes, justTurnedOn: true });
          });
        }}
      >
        <ol className="flex flex-col gap-3 text-sm">
          <li>
            <p className="font-semibold">1. Add FlipTally to your authenticator app</p>
            <p className="mt-1 text-muted">On this phone, tap the button. On a computer, scan the code with your phone.</p>
            <a href={setup.uri} className="mt-2 block rounded-xl border border-brand bg-brand-light py-2.5 text-center font-semibold text-brand-dark">
              Open in authenticator app
            </a>
            <div className="mt-3 flex justify-center rounded-2xl border border-border bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- server-made QR data URL */}
              <img src={setup.qr} alt="QR code to add FlipTally to an authenticator app" width={200} height={200} />
            </div>
            <p className="mt-2 text-xs text-muted">Or type this key into the app:</p>
            <p className="mt-1 select-all break-words rounded-lg bg-surface px-3 py-2 text-center font-mono text-sm">{setup.key}</p>
          </li>
          <li>
            <p className="font-semibold">2. Enter the 6-digit code it shows</p>
          </li>
        </ol>
        <input
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="123456"
          inputMode="numeric"
          autoComplete="one-time-code"
          className="input text-center font-mono text-2xl tracking-[0.4em]"
        />
        {errorBox}
        <button type="submit" disabled={busy || code.length !== 6} className={primary}>
          {busy ? "Checking…" : "Turn on"}
        </button>
        <button type="button" className={secondary} onClick={() => setStage({ name: "off" })}>
          Cancel
        </button>
      </form>
    );
  }

  if (stage.name === "codes") {
    const text = stage.codes.join("\n");
    return (
      <div className="mt-5 flex flex-col gap-3">
        {stage.justTurnedOn && (
          <p role="status" className="rounded-xl bg-brand-light px-3 py-2 text-sm font-semibold text-brand-dark">
            Two-step sign-in is on.
          </p>
        )}
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="font-semibold">Save your recovery codes</p>
          <p className="mt-1 text-sm text-muted">
            If you lose your phone, each of these lets you sign in once. Keep them somewhere safe, like a
            password manager. They&rsquo;re shown only now.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-sm">
            {stage.codes.map((c) => (
              <li key={c} className="select-all">{c}</li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="flex-1 rounded-lg border border-border py-2 text-sm font-semibold"
              onClick={() => navigator.clipboard?.writeText(text).catch(() => null)}
            >
              Copy
            </button>
            <a
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(`FlipTally recovery codes\n\n${text}\n`)}`}
              download="fliptally-recovery-codes.txt"
              className="flex-1 rounded-lg border border-border py-2 text-center text-sm font-semibold"
            >
              Download
            </a>
          </div>
        </div>
        <button
          className={primary}
          onClick={() => {
            setStage({ name: "on" });
            router.refresh();
          }}
        >
          I&rsquo;ve saved them
        </button>
      </div>
    );
  }

  return (
    <div className="mt-5 flex flex-col gap-3">
      <StatusCard on enabledAt={enabledAt} codesLeft={codesLeft} />
      {errorBox}
      <button className={secondary} onClick={() => askPassword("codes")}>
        Make new recovery codes
      </button>
      <button className={`${secondary} text-accent`} onClick={() => askPassword("disable")}>
        Turn off two-step sign-in
      </button>
    </div>
  );
}

function StatusCard({ on, enabledAt, codesLeft }: { on: boolean; enabledAt?: string | null; codesLeft?: number }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <p className="font-semibold">Two-step sign-in</p>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${on ? "bg-brand-light text-brand-dark" : "bg-background text-muted"}`}>
          {on ? "On" : "Off"}
        </span>
      </div>
      {on && (
        <p className="mt-1 text-sm text-muted">
          {enabledAt && `On since ${new Date(enabledAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}. `}
          {codesLeft} recovery code{codesLeft === 1 ? "" : "s"} left
          {codesLeft !== undefined && codesLeft <= 3 && " — make new ones soon"}.
        </p>
      )}
    </div>
  );
}
