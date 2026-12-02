"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api, errMsg } from "@/lib/client";
import { Button, Field, Input } from "@/components/ui";

function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/";
}

function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const qc = useQueryClient();
  const [login, setLogin] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/login", { body: { login, password } });
      qc.clear();
      router.replace(safeNext(sp.get("next")));
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300">{error}</div>}
      <Field label="Email or username" htmlFor="login">
        <Input id="login" autoComplete="username" autoFocus value={login} onChange={(e) => setLogin(e.target.value)} required />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!login || !password}>
        Sign in
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="mx-auto mt-10 max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Sign in to your Krillion account.</p>
      <div className="mt-8 rounded-2xl border border-line bg-bg-2/80 p-6 backdrop-blur">
        <React.Suspense>
          <LoginForm />
        </React.Suspense>
      </div>
      <p className="mt-6 text-center text-sm text-muted">
        New to Krillion? <Link href="/register" className="font-medium text-fg hover:text-accent">Create an account</Link>
      </p>
      <p className="mt-2 text-center text-xs text-subtle">
        Forgot your password? Krillion runs without an email service, so ask an administrator to help — see <Link href="/help#account" className="underline">Help</Link>.
      </p>
    </div>
  );
}
