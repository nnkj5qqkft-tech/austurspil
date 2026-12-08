import { Suspense } from "react";
import type { Metadata } from "next";
import { Discover } from "@/components/discover";

export const metadata: Metadata = { title: "Discover" };

export default function Page() {
  return (
    <Suspense>
      <Discover title="Discover" description="Browse the whole catalog with filters. Every filter is saved in the URL, so you can share what you find." preset={{}} />
    </Suspense>
  );
}
