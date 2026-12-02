import { Suspense } from "react";
import type { Metadata } from "next";
import { Discover } from "@/components/discover";

export const metadata: Metadata = { title: "Trending" };

export default function Page() {
  return (
    <Suspense>
      <Discover title="Trending" description="Games released in the last six months, ordered by how many players have added them on RAWG." preset={{ sort: "trending" }} />
    </Suspense>
  );
}
