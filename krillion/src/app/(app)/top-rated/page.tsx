import { Suspense } from "react";
import type { Metadata } from "next";
import { Discover } from "@/components/discover";

export const metadata: Metadata = { title: "Top Rated" };

export default function Page() {
  return (
    <Suspense>
      <Discover title="Top Rated" description="The highest critic-rated games of all time (Metacritic via RAWG)." preset={{ sort: "metacritic", metacritic: "85" }} />
    </Suspense>
  );
}
