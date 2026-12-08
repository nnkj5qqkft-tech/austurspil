import { Suspense } from "react";
import type { Metadata } from "next";
import { LibraryPage } from "@/components/library";

export const metadata: Metadata = { title: "Completed" };

export default function Page() {
  return <Suspense><LibraryPage title="Completed" description="Everything you've finished, including 100% completions." fixedStatus={["completed", "full_completed"]} /></Suspense>;
}
