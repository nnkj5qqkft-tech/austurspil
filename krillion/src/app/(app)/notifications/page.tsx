"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { api, useMe } from "@/lib/client";
import { SignInPrompt } from "@/components/game-dialogs";
import { NotificationRow, type Notif } from "@/components/shell";
import { Button, EmptyState, ErrorState, LinkButton, PageHeader, Skeleton } from "@/components/ui";

export default function NotificationsPage() {
  const { me, loading } = useMe();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications"], queryFn: () => api<{ items: Notif[]; unread: number }>("/notifications"), enabled: Boolean(me) });
  if (loading) return null;
  if (!me) return <SignInPrompt />;
  const markAll = async () => {
    await api("/notifications/read", { body: { ids: "all" } });
    qc.invalidateQueries({ queryKey: ["notifications"] });
    qc.invalidateQueries({ queryKey: ["notif-count"] });
  };
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Notifications" actions={<><LinkButton href="/settings?tab=notifications" size="sm" variant="ghost">Settings</LinkButton>{q.data?.unread ? <Button size="sm" onClick={markAll}>Mark all as read</Button> : null}</>} />
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-60" /> : !q.data!.items.length ? (
        <EmptyState icon={Bell} title="No notifications yet">Friend requests, replies, likes and release reminders will show up here.</EmptyState>
      ) : <div className="rounded-xl border border-line bg-card p-1">{q.data!.items.map((n) => <NotificationRow key={n.id} n={n} />)}</div>}
    </div>
  );
}
