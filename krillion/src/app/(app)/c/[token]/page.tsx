"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { ErrorState, Spinner } from "@/components/ui";

export default function SharedCollection() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const q = useQuery({ queryKey: ["shared", token], queryFn: () => api<{ id: number }>(`/collections/shared/${token}`) });
  React.useEffect(() => {
    if (q.data) router.replace(`/collections/${q.data.id}?token=${encodeURIComponent(token)}`);
  }, [q.data, router, token]);
  return <div className="mx-auto max-w-lg py-16">{q.error ? <ErrorState error={q.error} /> : <Spinner className="mx-auto size-8" />}</div>;
}
