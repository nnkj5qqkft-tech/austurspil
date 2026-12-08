"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellOff, Heart } from "lucide-react";
import { api, LIBRARY_KEYS, useAction, useMe } from "@/lib/client";
import type { GameCard } from "@/lib/types";
import { daysUntil, formatDate } from "@/lib/utils";
import { SignInPrompt } from "@/components/game-dialogs";
import { GameGrid } from "@/components/games";
import { EmptyState, ErrorState, LinkButton, PageHeader, Segmented, Tip } from "@/components/ui";

export default function WishlistPage() {
  const { me, loading } = useMe();
  const [filter, setFilter] = React.useState<"all" | "upcoming" | "released">("all");
  const q = useQuery({ queryKey: ["wishlist"], queryFn: () => api<{ notifyRelease: boolean; wishedAt: string; game: GameCard }[]>("/me/wishlist"), enabled: Boolean(me) });
  const notify = useAction((v: { id: number; on: boolean }) => api(`/me/wishlist/${v.id}`, { method: "PUT", body: { notifyRelease: v.on } }), { invalidate: LIBRARY_KEYS, success: (v) => (v.on ? "Release reminder on" : "Release reminder off") });
  if (loading) return null;
  if (!me) return <SignInPrompt title="Keep a wishlist" />;
  const today = new Date().toISOString().slice(0, 10);
  const items = (q.data ?? []).filter((w) => filter === "all" || (filter === "upcoming" ? !w.game.released || w.game.released > today || w.game.tba : w.game.released && w.game.released <= today));
  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Wishlist"
        description="Games you want. Turn on reminders to get notified on release day."
        actions={<Segmented value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "upcoming", label: "Upcoming" }, { value: "released", label: "Released" }]} />}
      />
      {q.error ? <ErrorState error={q.error} /> : q.data && !q.data.length ? (
        <EmptyState icon={Heart} title="Your wishlist is empty" action={<LinkButton href="/upcoming" variant="primary">Browse upcoming games</LinkButton>}>Use the heart on any game to add it here.</EmptyState>
      ) : (
        <GameGrid
          games={items.map((w) => w.game)}
          loading={q.isLoading}
          renderFooter={(g) => {
            const w = q.data!.find((x) => x.game.id === g.id)!;
            const upcoming = !g.tba && g.released && g.released > today;
            return (
              <div className="mt-1 flex items-center justify-between text-[11px] text-subtle">
                <span>{g.tba || !g.released ? "Release date TBA" : upcoming ? `Out ${formatDate(g.released)} · ${daysUntil(g.released)}d` : `Released ${formatDate(g.released)}`}</span>
                {(upcoming || g.tba || !g.released) && (
                  <Tip content={w.notifyRelease ? "Reminder on" : "Remind me on release"}>
                    <button onClick={() => notify.mutate({ id: g.id, on: !w.notifyRelease })} aria-label="Toggle release reminder" className="hover:text-fg">
                      {w.notifyRelease ? <Bell className="size-3.5 text-accent" /> : <BellOff className="size-3.5" />}
                    </button>
                  </Tip>
                )}
              </div>
            );
          }}
        />
      )}
    </div>
  );
}
