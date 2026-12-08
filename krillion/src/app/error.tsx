"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="grid min-h-[60dvh] place-items-center px-6">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Something broke</h1>
        <p className="mt-2 text-sm text-muted">An unexpected error happened while showing this page. Your data is safe.{error.digest && <> Reference: <code className="text-xs">{error.digest}</code></>}</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={reset} className="inline-flex h-9 items-center rounded-lg bg-accent px-4 text-sm font-medium text-white">Try again</button>
          <Link href="/" className="inline-flex h-9 items-center rounded-lg border border-line px-4 text-sm font-medium">Go home</Link>
        </div>
      </div>
    </div>
  );
}
