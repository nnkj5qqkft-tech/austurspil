import { Suspense } from "react";
import type { Metadata } from "next";
import { LibraryPage } from "@/components/library";

export const metadata: Metadata = { title: "My Library" };

export default function Page() {
  return <Suspense><LibraryPage title="My Library" /></Suspense>;
}
