import { Suspense } from "react";
import type { Metadata } from "next";
import { Discover } from "@/components/discover";

export const metadata: Metadata = { title: "New Releases" };

export default function Page() {
  return (
    <Suspense>
      <Discover title="New Releases" description="The newest games, most recent first." preset={{ sort: "recent" }} />
    </Suspense>
  );
}
