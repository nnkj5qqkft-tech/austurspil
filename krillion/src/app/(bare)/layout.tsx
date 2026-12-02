import Link from "next/link";
import { Logo } from "@/components/shell";

export default function BareLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_60%_at_50%_0%,color-mix(in_oklab,var(--accent)_18%,transparent),transparent)]" />
      <header className="relative flex h-16 items-center px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="Krillion home">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">Krillion</span>
        </Link>
      </header>
      <main className="relative px-4 pb-16">{children}</main>
    </div>
  );
}
