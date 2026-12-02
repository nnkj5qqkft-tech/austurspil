import { Suspense } from "react";
import type { Metadata } from "next";
import { Discover } from "@/components/discover";

export const metadata: Metadata = { title: "Upcoming" };

export default function Page() {
  return (
    <Suspense>
      <Discover title="Upcoming" description="Games with a release date in the next two years, soonest first. See the calendar for a month view." preset={{ sort: "upcoming" }} />
    </Suspense>
  );
}
