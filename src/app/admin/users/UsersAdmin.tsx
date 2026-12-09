"use client";

import { useState } from "react";
import type { PublicUser } from "@/lib/users";

type Row = PublicUser & { sales: number; devices: number };
type Notice = { kind: "password"; email: string; password: string; created: boolean } | null;

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data;
}

export default function UsersAdmin({ meId, initialUsers }: { meId: string; initialUsers: Row[] }) {
  const [users, setUsers] = useState(initialUsers);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  function replace(user: Partial<Row> & { id: string }) {
    setUsers((list) => list.map((u) => (u.id === user.id ? { ...u, ...user } : u)));
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  return (
    <div className="mt-4">
      {notice && (
        <div className="mb-4 rounded-2xl border border-brand bg-brand-light p-4 text-sm">
          <p className="font-semibold text-brand-dark">
            {notice.created ? "Account added." : "Password reset."} Temporary password for {notice.email}:
          </p>
          <p className="mt-2 select-all rounded-lg bg-surface px-3 py-2 font-mono text-base">{notice.password}</p>
          <p className="mt-2 text-muted">
            It&rsquo;s shown only once. Pass it on privately; they&rsquo;ll choose their own password when they sign in.
          </p>
          <button className="mt-2 text-sm font-semibold text-brand" onClick={() => setNotice(null)}>
            Done
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-accent-light px-3 py-2 text-sm text-accent">
          {error}
        </p>
      )}

      <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
        {users.map((u, i) => (
          <li key={u.id} className={i === users.length - 1 ? "" : "border-b border-border"}>
            {editing === u.id ? (
              <UserForm
                initial={u}
                isMe={u.id === meId}
                onCancel={() => setEditing(null)}
                onSave={(values) =>
                  run(async () => {
                    const { user } = await call(`/api/admin/users/${u.id}`, "PATCH", values);
                    replace(user);
                    setEditing(null);
                  })
                }
              />
            ) : (
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {u.name} {u.id === meId && <span className="font-normal text-muted">(you)</span>}
                    </p>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                    <p className="mt-1 text-xs text-muted">
                      {u.sales} sale{u.sales === 1 ? "" : "s"} · signed in on {u.devices} device{u.devices === 1 ? "" : "s"} ·{" "}
                      {u.lastSignInAt ? `last signed in ${new Date(u.lastSignInAt).toLocaleDateString("en-GB")}` : "never signed in"}
                      {u.mustChangePassword && " · must choose a password"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge tone={u.role === "ADMIN" ? "brand" : "muted"}>{u.role === "ADMIN" ? "Admin" : "User"}</Badge>
                    {u.twoStep && <Badge tone="brand">2-step</Badge>}
                    {u.blocked && <Badge tone="accent">Blocked</Badge>}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <SmallButton onClick={() => setEditing(u.id)}>Edit</SmallButton>
                  {u.id !== meId && (
                    <>
                      <SmallButton
                        onClick={() =>
                          run(async () => {
                            if (!confirm(`Reset the password for ${u.email}? They'll be signed out everywhere.`)) return;
                            const { temporaryPassword } = await call(`/api/admin/users/${u.id}/reset-password`, "POST");
                            replace({ id: u.id, mustChangePassword: true, devices: 0 });
                            setNotice({ kind: "password", email: u.email, password: temporaryPassword, created: false });
                          })
                        }
                      >
                        Reset password
                      </SmallButton>
                      <SmallButton
                        onClick={() =>
                          run(async () => {
                            const { user } = await call(`/api/admin/users/${u.id}`, "PATCH", { blocked: !u.blocked });
                            replace(user.blocked ? { ...user, devices: 0 } : user);
                          })
                        }
                      >
                        {u.blocked ? "Unblock" : "Block"}
                      </SmallButton>
                      {u.twoStep && (
                        <SmallButton
                          onClick={() =>
                            run(async () => {
                              if (!confirm(`Turn off two-step sign-in for ${u.email}? Only do this if they've lost their phone and recovery codes; they can then sign in with just their password.`)) return;
                              await call(`/api/admin/users/${u.id}/reset-two-step`, "POST");
                              replace({ id: u.id, twoStep: false });
                            })
                          }
                        >
                          Reset 2-step
                        </SmallButton>
                      )}
                      {u.devices > 0 && (
                        <SmallButton
                          onClick={() =>
                            run(async () => {
                              if (!confirm(`Sign ${u.email} out on all ${u.devices} device${u.devices === 1 ? "" : "s"}? Their account stays as it is.`)) return;
                              await call(`/api/admin/users/${u.id}/sign-out`, "POST");
                              replace({ id: u.id, devices: 0 });
                            })
                          }
                        >
                          Sign out everywhere
                        </SmallButton>
                      )}
                      <SmallButton
                        danger
                        onClick={() =>
                          run(async () => {
                            const what = u.sales > 0 ? ` and their ${u.sales} sale${u.sales === 1 ? "" : "s"}` : "";
                            if (!confirm(`Delete ${u.email}${what}? This can't be undone.`)) return;
                            await call(`/api/admin/users/${u.id}`, "DELETE");
                            setUsers((list) => list.filter((x) => x.id !== u.id));
                          })
                        }
                      >
                        Delete
                      </SmallButton>
                    </>
                  )}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {adding ? (
        <div className="mt-4 rounded-2xl border border-border bg-surface">
          <UserForm
            isMe={false}
            onCancel={() => setAdding(false)}
            onSave={(values) =>
              run(async () => {
                const { user, temporaryPassword } = await call("/api/admin/users", "POST", values);
                setUsers((list) => [...list, { ...user, sales: 0, devices: 0 }]);
                setNotice({ kind: "password", email: user.email, password: temporaryPassword, created: true });
                setAdding(false);
              })
            }
          />
        </div>
      ) : (
        <button
          onClick={() => {
            setAdding(true);
            setEditing(null);
          }}
          className="mt-4 w-full rounded-xl bg-brand-dark py-3 font-semibold text-white"
        >
          Add a user
        </button>
      )}
    </div>
  );
}

function UserForm({
  initial,
  isMe,
  onSave,
  onCancel,
}: {
  initial?: { name: string; email: string; role: string };
  isMe: boolean;
  onSave: (values: { name: string; email: string; role: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({ name: initial?.name ?? "", email: initial?.email ?? "", role: initial?.role ?? "USER" });
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="flex flex-col gap-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        await onSave(values);
        setSaving(false);
      }}
    >
      <input required value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} placeholder="Name" className="input" />
      <input required type="email" value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} placeholder="Email" className="input" />
      <div className="grid grid-cols-2 gap-2">
        {(["USER", "ADMIN"] as const).map((role) => (
          <button
            type="button"
            key={role}
            onClick={() => setValues({ ...values, role })}
            className={`rounded-xl border px-3 py-2 text-left ${values.role === role ? "border-brand bg-brand-light" : "border-border bg-surface"}`}
          >
            <p className="text-sm font-semibold">{role === "ADMIN" ? "Admin" : "User"}</p>
            <p className="text-xs text-muted">{role === "ADMIN" ? "Also manages users" : "Their own sales only"}</p>
          </button>
        ))}
      </div>
      {isMe && values.role !== "ADMIN" && (
        <p className="text-xs text-accent">You&rsquo;ll lose access to this page.</p>
      )}
      {!initial && (
        <p className="text-xs text-muted">FlipTally makes a temporary password for you to pass on. They choose their own at first sign-in.</p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="flex-1 rounded-xl bg-brand-dark py-2.5 font-semibold text-white disabled:opacity-60">
          {saving ? "Saving…" : initial ? "Save" : "Add user"}
        </button>
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-border bg-surface py-2.5 font-semibold">
          Cancel
        </button>
      </div>
    </form>
  );
}

function Badge({ tone, children }: { tone: "brand" | "accent" | "muted"; children: React.ReactNode }) {
  const cls = {
    brand: "bg-brand-light text-brand-dark",
    accent: "bg-accent-light text-accent",
    muted: "bg-background text-muted",
  }[tone];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${cls}`}>{children}</span>;
}

function SmallButton({ danger, onClick, children }: { danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${danger ? "border-accent-light text-accent" : "border-border"}`}
    >
      {children}
    </button>
  );
}
