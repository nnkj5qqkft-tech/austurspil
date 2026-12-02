"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, errMsg } from "@/lib/client";
import { Button, Field, Input } from "@/components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = React.useState({ email: "", username: "", password: "", birthYear: "" });
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const userOk = /^[a-zA-Z0-9_]{3,20}$/.test(f.username);
  const pwOk = f.password.length >= 10;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/register", { body: { ...f, birthYear: Number(f.birthYear) } });
      qc.clear();
      router.replace("/onboarding");
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto mt-10 max-w-sm">
      <div className="text-xs font-medium uppercase tracking-wider text-accent">Step 1 of 6</div>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-1 text-sm text-muted">Track every game you play, in one place.</p>
      <form onSubmit={submit} className="mt-8 space-y-4 rounded-2xl border border-line bg-bg-2/80 p-6 backdrop-blur" noValidate>
        {error && <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300">{error}</div>}
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" autoComplete="email" value={f.email} onChange={set("email")} required autoFocus />
        </Field>
        <Field label="Username" htmlFor="username" hint="3–20 letters, numbers or underscores." error={f.username && !userOk ? "Use 3–20 letters, numbers or underscores." : null}>
          <Input id="username" autoComplete="username" value={f.username} onChange={set("username")} required />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 10 characters." error={f.password && !pwOk ? "Use at least 10 characters." : null}>
          <Input id="password" type="password" autoComplete="new-password" value={f.password} onChange={set("password")} required />
        </Field>
        <Field label="Birth year" htmlFor="birthYear" hint="Used only to apply age-appropriate privacy defaults. You must be 13 or older.">
          <Input id="birthYear" type="number" inputMode="numeric" min={1900} max={new Date().getFullYear()} value={f.birthYear} onChange={set("birthYear")} required />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!f.email || !userOk || !pwOk || !f.birthYear}>
          Create account
        </Button>
        <p className="text-center text-xs text-subtle">The first account created on a new Krillion install becomes its administrator.</p>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-medium text-fg hover:text-accent">Sign in</Link>
      </p>
    </div>
  );
}
