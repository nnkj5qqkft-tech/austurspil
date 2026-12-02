import Link from "next/link";
import { Logo } from "@/components/shell";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="text-center">
        <Logo className="mx-auto size-10" />
        <p className="mt-8 text-sm font-medium text-accent">404</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">This level doesn&apos;t exist</h1>
        <p className="mt-2 text-sm text-muted">The page you&apos;re looking for was moved, deleted, or never spawned.</p>
        <div className="mt-8 flex justify-center gap-2">
          <Link href="/" className="inline-flex h-9 items-center rounded-lg bg-accent px-4 text-sm font-medium text-white hover:brightness-110">Back to home</Link>
          <Link href="/discover" className="inline-flex h-9 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-card">Discover games</Link>
        </div>
      </div>
    </div>
  );
}
