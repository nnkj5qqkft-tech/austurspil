"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Sparkles, X } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import type { GameCard } from "@/lib/types";
import { SignInPrompt } from "@/components/game-dialogs";
import { GameRow } from "@/components/games";
import { Button, Dialog, EmptyState, ErrorState, LinkButton, PageHeader, Skeleton } from "@/components/ui";

interface Row { key: string; title: string; reason: string; games: { game: GameCard; why: string }[] }

export default function RecommendationsPage() {
  const { me, loading } = useMe();
  const qc = useQueryClient();
  const [dismissedOpen, setDismissedOpen] = React.useState(false);
  const q = useQuery({ queryKey: ["recs"], queryFn: () => api<{ rows: Row[]; hasSignals: boolean }>("/me/recommendations"), enabled: Boolean(me), staleTime: 600_000 });
  const dismissed = useQuery({ queryKey: ["recs", "dismissed"], queryFn: () => api<GameCard[]>("/me/recommendations/dismissed"), enabled: dismissedOpen });
  const dismiss = useAction((g: GameCard) => api(`/me/recommendations/dismissed/${g.id}`, { method: "PUT" }), {
    success: (g) => `Hidden ${g.name}`,
    onDone: (g) => qc.setQueryData(["recs"], (old: { rows: Row[] } | undefined) => old && { ...old, rows: old.rows.map((r) => ({ ...r, games: r.games.filter((x) => x.game.id !== g.id) })) }),
  });
  const restore = useAction((g: GameCard) => api(`/me/recommendations/dismissed/${g.id}`, { method: "DELETE" }), { invalidate: [["recs"]], success: (g) => `${g.name} can be recommended again` });
  if (loading) return null;
  if (!me) return <SignInPrompt title="Get personal recommendations" />;
  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="For you"
        description="Built from your ratings, library, favorites, wishlist and friends. Each pick says why it's here."
        actions={<><Button size="sm" variant="ghost" onClick={() => setDismissedOpen(true)}>Hidden games</Button><LinkButton size="sm" href="/settings?tab=gaming">Adjust preferences</LinkButton></>}
      />
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : q.isLoading ? <div className="space-y-8">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64" />)}</div> : !q.data!.rows.length ? (
        <EmptyState icon={Sparkles} title={q.data!.hasSignals ? "No new recommendations right now" : "Tell us what you like"} action={<LinkButton href="/onboarding" variant="primary">Pick favorite genres & games</LinkButton>}>
          {q.data!.hasSignals ? "You've seen or dismissed everything we'd suggest. Rate more games to widen the net." : "Rate a few games, add favorites, or choose genres you enjoy and we'll take it from there."}
        </EmptyState>
      ) : (
        <div className="space-y-12">
          {q.data!.rows.map((r) => (
            <section key={r.key}>
              <div className="mb-3">
                <h2 className="text-[15px] font-semibold">{r.title}</h2>
                <p className="text-xs text-subtle">{r.reason}</p>
              </div>
              <GameRow
                games={r.games.map((g) => g.game)}
                label={r.title}
                renderFooter={(g) => (
                  <div className="mt-1 flex items-start justify-between gap-2 text-[11px] text-subtle">
                    <span className="line-clamp-2">{r.games.find((x) => x.game.id === g.id)?.why}</span>
                    <button onClick={(e) => { e.preventDefault(); dismiss.mutate(g); }} aria-label={`Not interested in ${g.name}`} title="Not interested" className="shrink-0 hover:text-fg"><X className="size-3.5" /></button>
                  </div>
                )}
              />
            </section>
          ))}
        </div>
      )}
      <Dialog open={dismissedOpen} onOpenChange={setDismissedOpen} title="Hidden recommendations" description="Games you said you're not interested in.">
        {dismissed.isLoading ? <Skeleton className="h-20" /> : !dismissed.data?.length ? <p className="text-sm text-muted">Nothing hidden.</p> : (
          <ul className="space-y-1">{dismissed.data.map((g) => <li key={g.id} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-card"><span className="text-sm">{g.name}</span><Button size="sm" variant="ghost" onClick={() => restore.mutate(g)}><RotateCcw className="size-3.5" /> Restore</Button></li>)}</ul>
        )}
      </Dialog>
    </div>
  );
}
