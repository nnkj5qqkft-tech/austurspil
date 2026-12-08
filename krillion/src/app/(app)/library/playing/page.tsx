import { Suspense } from "react";
import type { Metadata } from "next";
import { LibraryPage } from "@/components/library";

export const metadata: Metadata = { title: "Currently Playing" };

export default function Page() {
  return <Suspense><LibraryPage title="Currently Playing" description="Games you're playing or replaying right now." fixedStatus={["playing", "replaying"]} /></Suspense>;
}
